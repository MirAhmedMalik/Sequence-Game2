const express = require('express');
const http    = require('http');
const { Server } = require('socket.io');
const path    = require('path');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server);

const {
  createRoom, joinRoom, startGame, getRoomState,
  handleMove, broadcastGameState, activeRooms,
  createRoomVersusBots, scheduleAiTurns, rematch
} = require('./server/roomManager');

app.use(express.static(path.join(__dirname, '/')));

io.on('connection', (socket) => {
  console.log('Connected:', socket.id);

  // ─── Bot game ───
  socket.on('createRoomVersusBots', (data, callback) => {
    const botCount   = data.botCount   || 2;
    const difficulty = data.difficulty || 'medium';
    const name       = (data.name || 'Player').trim().slice(0, 18) || 'Player';

    const roomCode = createRoomVersusBots(socket.id, botCount, difficulty, name);
    socket.join(roomCode);
    console.log(`Bot Room ${roomCode} | ${botCount} bots | ${difficulty} | host: ${name}`);

    startGame(roomCode);
    io.to(roomCode).emit('gameStarted');
    broadcastGameState(io, roomCode);
    scheduleAiTurns(io, roomCode);
    callback({ success: true, roomCode, state: getRoomState(roomCode) });
  });

  // ─── Create room ───
  socket.on('createRoom', (data, callback) => {
    const name = ((data && data.name) || 'Player').trim().slice(0, 18) || 'Player';
    const roomCode = createRoom(socket.id, name);
    socket.join(roomCode);
    console.log(`Room ${roomCode} created by ${name}`);
    callback({ success: true, roomCode, state: getRoomState(roomCode) });
  });

  // ─── Join room ───
  socket.on('joinRoom', (data, callback) => {
    const roomCode = (typeof data === 'string' ? data : data.code).toUpperCase().trim();
    const name     = ((data && data.name) || 'Player').trim().slice(0, 18) || 'Player';
    const result   = joinRoom(roomCode, socket.id, name);
    if (!result.ok) return callback({ success: false, message: result.message });
    socket.join(roomCode);
    io.to(roomCode).emit('lobbyUpdate', getRoomState(roomCode));
    callback({ success: true, roomCode, state: getRoomState(roomCode) });
  });

  // ─── Start game (any room member) ───
  socket.on('startGame', (roomCode) => {
    const room = activeRooms.get(roomCode);
    if (room && room.players.some(p => p.id === socket.id)) {
      if (startGame(roomCode)) {
        io.to(roomCode).emit('gameStarted');
        broadcastGameState(io, roomCode);
      }
    }
  });

  // ─── Play move ───
  socket.on('playMove', ({ roomCode, card, row, col }, callback) => {
    const res = handleMove(io, roomCode, socket.id, { type: 'playMove', card, row, col });
    if (callback) callback(res);
  });

  // ─── Exchange dead card ───
  socket.on('exchangeDeadCard', ({ roomCode, card }, callback) => {
    const res = handleMove(io, roomCode, socket.id, { type: 'exchangeDead', card });
    if (callback) callback(res);
  });

  // ─── Rematch (any room member) ───
  socket.on('rematch', (roomCode, callback) => {
    const room = activeRooms.get(roomCode);
    if (!room || !room.players.some(p => p.id === socket.id)) {
      return callback && callback({ ok: false, error: 'You are not in this room' });
    }
    rematch(roomCode);
    startGame(roomCode);
    io.to(roomCode).emit('rematchStarted');
    broadcastGameState(io, roomCode);
    scheduleAiTurns(io, roomCode);
    if (callback) callback({ ok: true });
  });

  // ─── Disconnect ───
  socket.on('disconnect', () => {
    console.log('Disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
