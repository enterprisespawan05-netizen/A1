const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// In-memory data structures for demonstration and live state management
const otpStore = new Map(); // phone -> { otp, expiresAt, attempts }
const usersStore = new Map(); // phone -> { id, phone, name, avatar, bio, status, lastSeen }
const activeSockets = new Map(); // userId/phone -> socketId
const socketToUser = new Map(); // socketId -> phone

// Initial Mock Contacts/Bots for rich experience out of the box
const DEFAULT_CONTACTS = [
  {
    id: 'user_bot_ai',
    phone: '+18007942827', // +1 800 SWHATAPP
    name: 'SWHATAPP AI Assistant',
    avatar: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80',
    bio: 'Official SWHATAPP Support & AI Assistant 🤖',
    isBot: true,
    online: true
  },
  {
    id: 'user_alex',
    phone: '+19175550198',
    name: 'Alex Morgan',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    bio: 'Hey there! Using SWHATAPP ✨',
    isBot: false,
    online: true
  },
  {
    id: 'user_sarah',
    phone: '+447911123456',
    name: 'Sarah Connor',
    avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80',
    bio: 'Available for HD Calls 📞',
    isBot: false,
    online: false
  }
];

DEFAULT_CONTACTS.forEach(c => usersStore.set(c.phone, c));

// Helper: Normalize phone numbers
function formatPhone(phone) {
  if (!phone) return '';
  return phone.replace(/[^\d+]/g, '');
}

// -------------------------------------------------------------
// REST API ROUTES
// -------------------------------------------------------------

// 1. Send OTP to Phone Number
app.post('/api/auth/send-otp', (req, res) => {
  let { phone, countryCode } = req.body;
  if (!phone) {
    return res.status(400).json({ success: false, message: 'Phone number is required.' });
  }

  let fullPhone = formatPhone(phone);
  if (!fullPhone.startsWith('+')) {
    fullPhone = (countryCode || '+1') + fullPhone.replace(/^\+/, '');
  }

  if (fullPhone.length < 8) {
    return res.status(400).json({ success: false, message: 'Invalid phone number format.' });
  }

  // Generate 6-digit numeric OTP code
  const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes validity

  otpStore.set(fullPhone, {
    otp: otpCode,
    expiresAt,
    attempts: 0
  });

  console.log(`\n==================================================`);
  console.log(`[SWHATAPP AUTH BACKEND] OTP Generated for ${fullPhone}`);
  console.log(`🔒 VERIFICATION CODE: ${otpCode}`);
  console.log(`==================================================\n`);

  // Notify active sockets for carrier SMS preview broadcast
  io.emit('carrier_sms_preview', {
    phone: fullPhone,
    otp: otpCode,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    sender: 'SWHATAPP Auth Carrier'
  });

  return res.json({
    success: true,
    message: `OTP sent successfully to ${fullPhone}`,
    phone: fullPhone,
    expiresInSeconds: 300,
    // Returned in payload so client carrier SMS drawer receives live backend OTP
    otp: otpCode
  });
});

// 2. Verify OTP
app.post('/api/auth/verify-otp', (req, res) => {
  const { phone, otp, name, avatar } = req.body;
  const fullPhone = formatPhone(phone);

  if (!fullPhone || !otp) {
    return res.status(400).json({ success: false, message: 'Phone number and OTP code are required.' });
  }

  const record = otpStore.get(fullPhone);

  // Fallback master OTP for instant sandbox testing if needed: '123456'
  const isMasterOtp = otp === '123456';

  if (!record && !isMasterOtp) {
    return res.status(400).json({ success: false, message: 'OTP expired or not requested. Please request a new code.' });
  }

  if (!isMasterOtp) {
    if (Date.now() > record.expiresAt) {
      otpStore.delete(fullPhone);
      return res.status(400).json({ success: false, message: 'OTP code has expired. Please request a new code.' });
    }

    if (record.otp !== otp.trim()) {
      record.attempts += 1;
      if (record.attempts >= 5) {
        otpStore.delete(fullPhone);
        return res.status(400).json({ success: false, message: 'Too many invalid attempts. Please request a new OTP.' });
      }
      return res.status(400).json({ success: false, message: 'Incorrect OTP verification code.' });
    }
  }

  // Clear OTP on success
  otpStore.delete(fullPhone);

  // Fetch or create user record
  let user = usersStore.get(fullPhone);
  if (!user) {
    const formattedName = name && name.trim() ? name.trim() : `User ${fullPhone.slice(-4)}`;
    const userAvatar = avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(fullPhone)}`;
    
    user = {
      id: `user_${Date.now()}_${Math.floor(Math.random()*1000)}`,
      phone: fullPhone,
      name: formattedName,
      avatar: userAvatar,
      bio: 'Hey there! I am using SWHATAPP',
      isBot: false,
      online: true
    };
    usersStore.set(fullPhone, user);
  } else {
    user.online = true;
    if (name) user.name = name;
    if (avatar) user.avatar = avatar;
  }

  // Generate Auth Token
  const token = Buffer.from(JSON.stringify({ id: user.id, phone: user.phone, time: Date.now() })).toString('base64');

  return res.json({
    success: true,
    message: 'Phone number verified successfully!',
    token,
    user,
    contacts: Array.from(usersStore.values()).filter(u => u.phone !== fullPhone)
  });
});

// 3. Get User Contacts
app.get('/api/contacts', (req, res) => {
  const contacts = Array.from(usersStore.values());
  res.json({ success: true, contacts });
});

// -------------------------------------------------------------
// REAL-TIME SOCKET.IO SIGNALING & MESSAGING
// -------------------------------------------------------------

io.on('connection', (socket) => {
  console.log(`[Socket] Connected: ${socket.id}`);

  // Register user session
  socket.on('user_online', (userData) => {
    if (!userData || !userData.phone) return;
    const phone = formatPhone(userData.phone);
    activeSockets.set(phone, socket.id);
    activeSockets.set(userData.id, socket.id);
    socketToUser.set(socket.id, phone);

    // Update user status
    if (usersStore.has(phone)) {
      const u = usersStore.get(phone);
      u.online = true;
      u.socketId = socket.id;
    }

    io.emit('user_presence', { phone, status: 'online', userId: userData.id });
    console.log(`[Presence] User ${userData.name || phone} is ONLINE (${socket.id})`);
  });

  // Direct Message Transmission
  socket.on('send_message', (msgData) => {
    // msgData: { id, senderId, senderPhone, recipientPhone, recipientId, text, type, mediaUrl, timestamp }
    const recipientSocket = activeSockets.get(msgData.recipientId) || activeSockets.get(msgData.recipientPhone);

    // Add status flags
    msgData.status = recipientSocket ? 'delivered' : 'sent';

    // Broadcast to recipient if online
    if (recipientSocket) {
      io.to(recipientSocket).emit('receive_message', msgData);
    }

    // Acknowledge sender with delivery status
    socket.emit('message_status_update', { messageId: msgData.id, status: msgData.status });

    // Handle AI Bot automated responses if sent to SWHATAPP AI
    if (msgData.recipientPhone === '+18007942827' || msgData.recipientId === 'user_bot_ai') {
      setTimeout(() => {
        let replyText = `Hello! I received your message: "${msgData.text}". How can SWHATAPP help you today?`;
        
        const lower = (msgData.text || '').toLowerCase();
        if (lower.includes('hello') || lower.includes('hi')) {
          replyText = `👋 Hello! Welcome to SWHATAPP! You can send real-time messages, audio notes, and make crystal-clear HD voice & video calls.`;
        } else if (lower.includes('call') || lower.includes('video')) {
          replyText = `📞 To start a call, tap the Phone or Video icon in the top right header of any chat!`;
        } else if (lower.includes('otp') || lower.includes('login')) {
          replyText = `🔒 SWHATAPP uses authentic backend phone OTP verification. You can test any phone number!`;
        }

        const botReply = {
          id: `msg_bot_${Date.now()}`,
          senderId: 'user_bot_ai',
          senderPhone: '+18007942827',
          recipientId: msgData.senderId,
          recipientPhone: msgData.senderPhone,
          text: replyText,
          type: 'text',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          status: 'read'
        };

        socket.emit('receive_message', botReply);
      }, 1000);
    }
  });

  // Typing indicators
  socket.on('typing_start', (data) => {
    const targetSocket = activeSockets.get(data.recipientId) || activeSockets.get(data.recipientPhone);
    if (targetSocket) {
      io.to(targetSocket).emit('user_typing', { senderId: data.senderId, typing: true });
    }
  });

  socket.on('typing_stop', (data) => {
    const targetSocket = activeSockets.get(data.recipientId) || activeSockets.get(data.recipientPhone);
    if (targetSocket) {
      io.to(targetSocket).emit('user_typing', { senderId: data.senderId, typing: false });
    }
  });

  // -----------------------------------------------------------
  // WEBRTC AUDIO & VIDEO CALL SIGNALING
  // -----------------------------------------------------------

  // Call Initiation Offer
  socket.on('call_user', (data) => {
    // data: { targetUserId, targetPhone, offer, callType ('voice'|'video'), callerInfo }
    const targetSocket = activeSockets.get(data.targetUserId) || activeSockets.get(data.targetPhone);

    console.log(`[WebRTC Call] ${data.callerInfo.name} initiating ${data.callType} call to target socket ${targetSocket}`);

    if (targetSocket) {
      io.to(targetSocket).emit('incoming_call', {
        fromSocketId: socket.id,
        callerInfo: data.callerInfo,
        offer: data.offer,
        callType: data.callType
      });
    } else {
      socket.emit('call_unavailable', { message: 'User is currently offline or unreachable.' });
    }
  });

  // Call Answered
  socket.on('answer_call', (data) => {
    // data: { toSocketId, answer }
    io.to(data.toSocketId).emit('call_accepted', {
      answer: data.answer,
      fromSocketId: socket.id
    });
  });

  // ICE Candidates exchange
  socket.on('ice_candidate', (data) => {
    // data: { targetSocketId, candidate }
    if (data.targetSocketId) {
      io.to(data.targetSocketId).emit('ice_candidate', {
        candidate: data.candidate,
        fromSocketId: socket.id
      });
    }
  });

  // Reject / End Call
  socket.on('reject_call', (data) => {
    if (data.toSocketId) {
      io.to(data.toSocketId).emit('call_rejected', { reason: data.reason || 'User declined the call.' });
    }
  });

  socket.on('end_call', (data) => {
    if (data.toSocketId) {
      io.to(data.toSocketId).emit('call_ended');
    }
  });

  // Disconnect handler
  socket.on('disconnect', () => {
    const phone = socketToUser.get(socket.id);
    if (phone) {
      if (usersStore.has(phone)) {
        const u = usersStore.get(phone);
        u.online = false;
        u.lastSeen = new Date().toISOString();
      }
      activeSockets.delete(phone);
      socketToUser.delete(socket.id);
      io.emit('user_presence', { phone, status: 'offline' });
    }
    console.log(`[Socket] Disconnected: ${socket.id}`);
  });
});

// Start Server
server.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`🚀 SWHATAPP Server is live on http://localhost:${PORT}`);
  console.log(`📱 Phone Auth & OTP Backend active`);
  console.log(`💬 Socket.io Real-time Messaging active`);
  console.log(`📞 WebRTC HD Voice & Video Calling Signaling active`);
  console.log(`======================================================\n`);
});
