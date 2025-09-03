const express = require('express');
const http = require('http');
const WebSocket = require('ws');

const PORT = process.env.PORT || 5000;
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server, path: '/ws' });

// Map username -> WebSocket
const clients = new Map();

function send(ws, payload) {
  try {
    ws.send(JSON.stringify(payload));
  } catch (e) {
    console.error('Failed to send', e);
  }
}

wss.on('connection', (ws) => {
  let username = null;

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);

      if (data.type === 'identify') {
        username = String(data.username || '').trim();
        if (!username) return;
        clients.set(username, ws);
        console.log('identified:', username);
        return;
      }

      if (data.type === 'sendFriendRequest') {
        const to = String(data.to || '').trim();
        const from = String(data.from || username || '').trim();
        const target = clients.get(to);
        if (target) {
          send(target, { type: 'friendRequest', from });
        }
        return;
      }

      if (data.type === 'acceptFriendRequest') {
        const from = String(data.from || '').trim();
        const to = String(data.to || username || '').trim();
        const target = clients.get(from);
        if (target) {
          send(target, { type: 'friendRequestAccepted', to });
        }
        return;
      }

      if (data.type === 'rejectFriendRequest') {
        const from = String(data.from || '').trim();
        const to = String(data.to || username || '').trim();
        const target = clients.get(from);
        if (target) {
          send(target, { type: 'friendRequestRejected', to });
        }
        return;
      }

      if (data.type === 'removeFriend') {
        const from = String(data.from || '').trim();
        const to = String(data.to || '').trim();
        const target = clients.get(to);
        if (target) {
          send(target, { type: 'friendRemoved', from });
        }
        return;
      }

      if (data.type === 'chatMessage') {
        const to = String(data.to || '').trim();
        const from = String(data.from || username || '').trim();
        const text = String(data.text || '');
        const ts = Date.now();
        const target = clients.get(to);
        if (target) {
          send(target, { type: 'chatMessage', from, text, timestamp: ts });
        }
        // Optionally acknowledge back to sender
        send(ws, { type: 'chatAck', to, text, timestamp: ts });
        return;
      }
    } catch (e) {
      console.error('Invalid message', e);
    }
  });

  ws.on('close', () => {
    if (username && clients.get(username) === ws) {
      clients.delete(username);
    }
  });
});

app.get('/', (_req, res) => {
  res.send('Realtime server running');
});

server.listen(PORT, () => {
  console.log(`Realtime server on http://localhost:${PORT}`);
});
