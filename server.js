// server.js
const express = require('express');
const http = require('http');
const { Server } = require("socket.io");
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

let waitingUser = null;
let totalUsers = 0;

io.on('connection', (socket) => {
    // 1. Update User Count
    totalUsers++;
    io.emit('user_count', totalUsers); // Tell everyone the new count

    console.log(`User connected. Total: ${totalUsers}`);

    // 2. Handle Matching Logic
    socket.on('find_partner', () => {
        if (waitingUser) {
            const partnerId = waitingUser.id;
            io.to(partnerId).emit('match_found', { partnerId: socket.id, initiator: true });
            io.to(socket.id).emit('match_found', { partnerId: partnerId, initiator: false });
            waitingUser = null;
        } else {
            waitingUser = socket;
            socket.emit('waiting_for_partner');
        }
    });

    // 3. Handle Signaling (WebRTC)
    socket.on('signal', (data) => {
        io.to(data.target).emit('signal', {
            sender: socket.id,
            type: data.type,
            payload: data.payload
        });
    });

    // 4. Handle Disconnect
    socket.on('disconnect', () => {
        totalUsers--;
        io.emit('user_count', totalUsers); // Update count for everyone else

        if (waitingUser === socket) {
            waitingUser = null;
        }
        console.log(`User disconnected. Total: ${totalUsers}`);
    });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});