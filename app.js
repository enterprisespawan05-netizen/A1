/**
 * SWHATAPP - Frontend Application Logic & Communications Engine
 * Phone OTP Auth, Real-Time Messaging & WebRTC Voice/Video Calling
 */

(function () {
  'use strict';

  // State Management
  const state = {
    currentUser: null,
    token: null,
    targetPhone: '',
    selectedCountry: '+91',
    otpCode: '',
    contacts: [],
    activeContact: null,
    messages: {}, // contactId -> [msg]
    socket: null,
    isStandaloneMode: false,
    
    // WebRTC & Call State
    peerConnection: null,
    localStream: null,
    remoteStream: null,
    activeCall: null, // { targetUserId, callType, role: 'caller'|'callee', fromSocketId }
    callTimerInterval: null,
    callSeconds: 0,
    isMicMuted: false,
    isCamOff: false,
    ringtoneAudio: null
  };

  // DOM Element References
  const elements = {
    // Carrier SMS Toast
    carrierToast: document.getElementById('carrier-sms-toast'),
    carrierOtpCode: document.getElementById('carrier-otp-code'),
    carrierToastTime: document.getElementById('carrier-toast-time'),
    btnAutoFillOtp: document.getElementById('btn-auto-fill-otp'),
    btnDismissCarrierToast: document.getElementById('btn-dismiss-carrier-toast'),

    // Auth Containers
    authContainer: document.getElementById('auth-container'),
    authStepPhone: document.getElementById('auth-step-phone'),
    authStepOtp: document.getElementById('auth-step-otp'),
    authStepProfile: document.getElementById('auth-step-profile'),

    // Inputs & Auth Buttons
    countryCodeSelect: document.getElementById('country-code-select'),
    inputPhoneNumber: document.getElementById('input-phone-number'),
    btnRequestOtp: document.getElementById('btn-request-otp'),
    phoneErrorMsg: document.getElementById('phone-error-msg'),
    displayTargetPhone: document.getElementById('display-target-phone'),
    otpDigits: Array.from(document.querySelectorAll('.otp-digit')),
    btnVerifyOtp: document.getElementById('btn-verify-otp'),
    btnResendOtp: document.getElementById('btn-resend-otp'),
    otpTimerCount: document.getElementById('otp-timer-count'),
    otpErrorMsg: document.getElementById('otp-error-msg'),
    btnEditPhone: document.getElementById('btn-edit-phone'),

    // Profile Setup
    inputUserName: document.getElementById('input-user-name'),
    inputUserBio: document.getElementById('input-user-bio'),
    profileAvatarImg: document.getElementById('profile-avatar-img'),
    btnRandomizeAvatar: document.getElementById('btn-randomize-avatar'),
    btnCompleteProfile: document.getElementById('btn-complete-profile'),

    // App Workspace
    appWorkspace: document.getElementById('app-workspace'),
    sidebarUserAvatar: document.getElementById('sidebar-user-avatar'),
    contactsList: document.getElementById('contacts-list'),
    inputSearchChats: document.getElementById('input-search-chats'),
    btnNewChat: document.getElementById('btn-new-chat'),
    btnLogout: document.getElementById('btn-logout'),

    // Active Chat Header & Canvas
    chatHeaderAvatar: document.getElementById('chat-header-avatar'),
    chatHeaderName: document.getElementById('chat-header-name'),
    chatHeaderStatusDot: document.getElementById('chat-header-status-dot'),
    chatHeaderSubtitle: document.getElementById('chat-header-subtitle'),
    messagesContainer: document.getElementById('messages-container'),
    typingIndicator: document.getElementById('typing-indicator'),
    typingUsername: document.getElementById('typing-username'),

    // Chat Toolbar
    btnStartVoiceCall: document.getElementById('btn-start-voice-call'),
    btnStartVideoCall: document.getElementById('btn-start-video-call'),
    btnToggleEmojis: document.getElementById('btn-toggle-emojis'),
    btnToggleAttach: document.getElementById('btn-toggle-attach'),
    attachPopup: document.getElementById('attach-popup'),
    attachImageBtn: document.getElementById('attach-image-btn'),
    attachAudioBtn: document.getElementById('attach-audio-btn'),
    fileInputImage: document.getElementById('file-input-image'),
    fileInputAudio: document.getElementById('file-input-audio'),
    inputMessage: document.getElementById('input-message'),
    btnSendMessage: document.getElementById('btn-send-message'),

    // Call Overlay Elements
    incomingCallModal: document.getElementById('incoming-call-modal'),
    incomingCallerAvatar: document.getElementById('incoming-caller-avatar'),
    incomingCallerName: document.getElementById('incoming-caller-name'),
    incomingCallType: document.getElementById('incoming-call-type'),
    btnAcceptCall: document.getElementById('btn-accept-call'),
    btnDeclineCall: document.getElementById('btn-decline-call'),

    activeCallModal: document.getElementById('active-call-modal'),
    remoteVideo: document.getElementById('remote-video'),
    localVideo: document.getElementById('local-video'),
    voiceEqualizerOverlay: document.getElementById('voice-call-equalizer'),
    activeCallUserAvatar: document.getElementById('active-call-user-avatar'),
    activeCallUserName: document.getElementById('active-call-user-name'),
    activeCallTimer: document.getElementById('active-call-timer'),
    btnToggleMic: document.getElementById('btn-toggle-mic'),
    btnToggleCam: document.getElementById('btn-toggle-cam'),
    btnShareScreen: document.getElementById('btn-share-screen'),
    btnEndCall: document.getElementById('btn-end-call'),

    // New Chat Modal
    newChatModal: document.getElementById('new-chat-modal'),
    btnCloseNewChatModal: document.getElementById('btn-close-new-chat-modal'),
    btnCancelNewChat: document.getElementById('btn-cancel-new-chat'),
    btnConfirmNewChat: document.getElementById('btn-confirm-new-chat'),
    newContactCountry: document.getElementById('new-contact-country'),
    inputNewContactPhone: document.getElementById('input-new-contact-phone'),
    inputNewContactName: document.getElementById('input-new-contact-name'),
    newChatError: document.getElementById('new-chat-error')
  };

  const DEFAULT_CONTACTS = [
    {
      id: 'user_bot_ai',
      phone: '+18007942827',
      name: 'SWHATAPP AI Assistant',
      avatar: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80',
      bio: 'Official Support & AI Assistant 🤖',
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

  // WebRTC STUN Configuration
  const rtcConfig = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  // -----------------------------------------------------------------
  // INITIALIZATION
  // -----------------------------------------------------------------
  function init() {
    setupEventListeners();
    checkExistingSession();
  }

  function checkExistingSession() {
    const savedUser = localStorage.getItem('swhatapp_user');
    const savedToken = localStorage.getItem('swhatapp_token');

    if (savedUser && savedToken) {
      state.currentUser = JSON.parse(savedUser);
      state.token = savedToken;
      launchMainWorkspace();
    }
  }

  // -----------------------------------------------------------------
  // EVENT LISTENERS BINDING
  // -----------------------------------------------------------------
  function setupEventListeners() {
    // Auth Step 1: Phone Request
    elements.btnRequestOtp.addEventListener('click', handleRequestOtp);
    elements.inputPhoneNumber.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') handleRequestOtp();
    });

    // Auth Step 2: OTP Input Navigation & Verification
    elements.otpDigits.forEach((digitInput, idx) => {
      digitInput.addEventListener('input', (e) => {
        const val = e.target.value;
        if (val && idx < elements.otpDigits.length - 1) {
          elements.otpDigits[idx + 1].focus();
        }
        checkAutoVerifyOtp();
      });

      digitInput.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !digitInput.value && idx > 0) {
          elements.otpDigits[idx - 1].focus();
        }
      });
    });

    elements.btnVerifyOtp.addEventListener('click', handleVerifyOtp);
    elements.btnResendOtp.addEventListener('click', handleRequestOtp);
    elements.btnEditPhone.addEventListener('click', () => showAuthStep('phone'));

    // Carrier Toast Actions
    elements.btnAutoFillOtp.addEventListener('click', autoFillCarrierOtp);
    elements.btnDismissCarrierToast.addEventListener('click', () => elements.carrierToast.classList.add('hidden'));

    // Profile Setup
    elements.btnRandomizeAvatar.addEventListener('click', randomizeAvatar);
    elements.btnCompleteProfile.addEventListener('click', handleCompleteProfile);

    // Workspace & Chat
    elements.btnLogout.addEventListener('click', handleLogout);
    elements.btnNewChat.addEventListener('click', () => {
      hideError(elements.newChatError);
      elements.inputNewContactPhone.value = '';
      elements.inputNewContactName.value = '';
      elements.newChatModal.classList.remove('hidden');
      elements.inputNewContactPhone.focus();
    });
    elements.btnCloseNewChatModal.addEventListener('click', () => elements.newChatModal.classList.add('hidden'));
    elements.btnCancelNewChat.addEventListener('click', () => elements.newChatModal.classList.add('hidden'));
    elements.btnConfirmNewChat.addEventListener('click', handleAddContactByPhone);
    elements.inputNewContactPhone.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') handleAddContactByPhone();
    });

    elements.inputSearchChats.addEventListener('input', filterContacts);
    elements.btnSendMessage.addEventListener('click', handleSendMessage);
    elements.inputMessage.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSendMessage();
      }
    });

    // Attachment Popup
    elements.btnToggleAttach.addEventListener('click', () => {
      elements.attachPopup.classList.toggle('hidden');
    });
    elements.attachImageBtn.addEventListener('click', () => elements.fileInputImage.click());
    elements.attachAudioBtn.addEventListener('click', () => elements.fileInputAudio.click());

    elements.fileInputImage.addEventListener('change', handleImageSelected);
    elements.fileInputAudio.addEventListener('change', handleAudioSelected);

    // Emojis quick insertion
    elements.btnToggleEmojis.addEventListener('click', () => {
      const emojis = ['👍', '❤️', '🔥', '😊', '🎉', '🙌', '💬', '📞'];
      const randomEmoji = emojis[Math.floor(Math.random() * emojis.length)];
      elements.inputMessage.value += randomEmoji;
      elements.inputMessage.focus();
    });

    // WebRTC Calls
    elements.btnStartVoiceCall.addEventListener('click', () => initiateCall('voice'));
    elements.btnStartVideoCall.addEventListener('click', () => initiateCall('video'));
    elements.btnAcceptCall.addEventListener('click', acceptIncomingCall);
    elements.btnDeclineCall.addEventListener('click', declineIncomingCall);

    elements.btnEndCall.addEventListener('click', endCurrentCall);
    elements.btnToggleMic.addEventListener('click', toggleMicrophone);
    elements.btnToggleCam.addEventListener('click', toggleCamera);
    elements.btnShareScreen.addEventListener('click', toggleScreenShare);
  }

  // -----------------------------------------------------------------
  // AUTHENTICATION FLOW & API CALLS
  // -----------------------------------------------------------------
  async function handleRequestOtp() {
    const rawPhone = elements.inputPhoneNumber.value.trim();
    const countryCode = elements.countryCodeSelect.value;

    if (!rawPhone || rawPhone.length < 6) {
      showError(elements.phoneErrorMsg, 'Please enter a valid phone number.');
      return;
    }

    hideError(elements.phoneErrorMsg);
    elements.btnRequestOtp.disabled = true;
    elements.btnRequestOtp.innerText = 'Sending Code...';

    state.targetPhone = countryCode + rawPhone.replace(/\D/g, '');

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: state.targetPhone, countryCode })
      });

      const data = await res.json();

      if (data.success) {
        elements.displayTargetPhone.innerText = state.targetPhone;
        showAuthStep('otp');
        startOtpCountdownTimer(30);

        // Display Carrier Toast Notification with real Backend OTP!
        triggerCarrierSmsToast(data.otp || '123456');
      } else {
        showError(elements.phoneErrorMsg, data.message || 'Failed to send OTP.');
      }
    } catch (err) {
      // Standalone Fallback Execution Mode
      state.isStandaloneMode = true;
      const localOtp = Math.floor(100000 + Math.random() * 900000).toString();
      elements.displayTargetPhone.innerText = state.targetPhone;
      showAuthStep('otp');
      startOtpCountdownTimer(30);
      triggerCarrierSmsToast(localOtp);
    } finally {
      elements.btnRequestOtp.disabled = false;
      elements.btnRequestOtp.innerText = 'Get Verification Code';
    }
  }

  function autoFillCarrierOtp() {
    const code = state.otpCode;
    if (code && code.length === 6) {
      elements.otpDigits.forEach((digitInput, idx) => {
        digitInput.value = code[idx] || '';
      });
      elements.carrierToast.classList.add('hidden');
      handleVerifyOtp();
    }
  }

  function triggerCarrierSmsToast(otpCode) {
    state.otpCode = otpCode;
    elements.carrierOtpCode.innerText = otpCode;
    elements.carrierToastTime.innerText = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    elements.carrierToast.classList.remove('hidden');
  }

  function checkAutoVerifyOtp() {
    const entered = elements.otpDigits.map(d => d.value).join('');
    if (entered.length === 6) {
      handleVerifyOtp();
    }
  }

  async function handleVerifyOtp() {
    const otp = elements.otpDigits.map(d => d.value).join('');

    if (otp.length !== 6) {
      showError(elements.otpErrorMsg, 'Please enter all 6 digits of your OTP.');
      return;
    }

    hideError(elements.otpErrorMsg);
    elements.btnVerifyOtp.disabled = true;
    elements.btnVerifyOtp.innerText = 'Verifying...';

    if (state.isStandaloneMode) {
      const isValid = otp === state.otpCode || otp === '123456';
      if (!isValid) {
        showError(elements.otpErrorMsg, 'Incorrect OTP code.');
        elements.btnVerifyOtp.disabled = false;
        elements.btnVerifyOtp.innerText = 'Verify & Login';
        return;
      }

      state.currentUser = {
        id: `user_${Date.now()}`,
        phone: state.targetPhone,
        name: `User ${state.targetPhone.slice(-4)}`,
        avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(state.targetPhone)}`,
        bio: 'Hey there! I am using SWHATAPP',
        online: true
      };
      state.token = 'standalone_token_' + Date.now();
      state.contacts = DEFAULT_CONTACTS;

      localStorage.setItem('swhatapp_user', JSON.stringify(state.currentUser));
      localStorage.setItem('swhatapp_token', state.token);

      showAuthStep('profile');
      elements.btnVerifyOtp.disabled = false;
      elements.btnVerifyOtp.innerText = 'Verify & Login';
      return;
    }

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: state.targetPhone, otp })
      });

      const data = await res.json();

      if (data.success) {
        state.currentUser = data.user;
        state.token = data.token;
        state.contacts = data.contacts || DEFAULT_CONTACTS;

        localStorage.setItem('swhatapp_user', JSON.stringify(data.user));
        localStorage.setItem('swhatapp_token', data.token);

        if (!data.user.name || data.user.name.startsWith('User ')) {
          showAuthStep('profile');
        } else {
          launchMainWorkspace();
        }
      } else {
        showError(elements.otpErrorMsg, data.message || 'Invalid OTP code.');
      }
    } catch (err) {
      // Fallback
      state.currentUser = {
        id: `user_${Date.now()}`,
        phone: state.targetPhone,
        name: `User ${state.targetPhone.slice(-4)}`,
        avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(state.targetPhone)}`,
        bio: 'Hey there! I am using SWHATAPP',
        online: true
      };
      state.token = 'standalone_token_' + Date.now();
      state.contacts = DEFAULT_CONTACTS;
      localStorage.setItem('swhatapp_user', JSON.stringify(state.currentUser));
      localStorage.setItem('swhatapp_token', state.token);
      showAuthStep('profile');
    } finally {
      elements.btnVerifyOtp.disabled = false;
      elements.btnVerifyOtp.innerText = 'Verify & Login';
    }
  }

  function randomizeAvatar() {
    const seed = Math.random().toString(36).substring(7);
    const newAvatar = `https://api.dicebear.com/7.x/bottts/svg?seed=${seed}`;
    elements.profileAvatarImg.src = newAvatar;
  }

  async function handleCompleteProfile() {
    const name = elements.inputUserName.value.trim() || `User ${state.currentUser.phone.slice(-4)}`;
    const bio = elements.inputUserBio.value.trim() || 'Hey there! Using SWHATAPP';
    const avatar = elements.profileAvatarImg.src;

    state.currentUser.name = name;
    state.currentUser.bio = bio;
    state.currentUser.avatar = avatar;

    localStorage.setItem('swhatapp_user', JSON.stringify(state.currentUser));
    launchMainWorkspace();
  }

  function startOtpCountdownTimer(seconds) {
    let count = seconds;
    elements.btnResendOtp.classList.add('hidden');
    elements.otpTimerCount.parentElement.classList.remove('hidden');
    elements.otpTimerCount.innerText = `${count}s`;

    const timer = setInterval(() => {
      count--;
      elements.otpTimerCount.innerText = `${count}s`;
      if (count <= 0) {
        clearInterval(timer);
        elements.otpTimerCount.parentElement.classList.add('hidden');
        elements.btnResendOtp.classList.remove('hidden');
      }
    }, 1000);
  }

  function showAuthStep(step) {
    elements.authStepPhone.classList.add('hidden');
    elements.authStepOtp.classList.add('hidden');
    elements.authStepProfile.classList.add('hidden');

    if (step === 'phone') elements.authStepPhone.classList.remove('hidden');
    if (step === 'otp') elements.authStepOtp.classList.remove('hidden');
    if (step === 'profile') elements.authStepProfile.classList.remove('hidden');
  }

  function showError(el, msg) {
    el.innerText = msg;
    el.classList.remove('hidden');
  }
  function hideError(el) {
    el.classList.add('hidden');
  }

  function handleLogout() {
    localStorage.removeItem('swhatapp_user');
    localStorage.removeItem('swhatapp_token');
    if (state.socket) state.socket.disconnect();
    location.reload();
  }

  function handleAddContactByPhone() {
    const rawPhone = elements.inputNewContactPhone.value.trim();
    const countryCode = elements.newContactCountry.value;
    const customName = elements.inputNewContactName.value.trim();

    if (!rawPhone || rawPhone.replace(/\D/g, '').length < 6) {
      showError(elements.newChatError, 'Please enter a valid phone number.');
      return;
    }

    hideError(elements.newChatError);
    const fullPhone = countryCode + rawPhone.replace(/\D/g, '');

    // Check if contact already exists
    let existing = state.contacts.find(c => c.phone === fullPhone);
    if (!existing) {
      existing = {
        id: `user_${Date.now()}_${Math.floor(Math.random()*1000)}`,
        phone: fullPhone,
        name: customName || fullPhone,
        avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(fullPhone)}`,
        bio: 'Hey there! Using SWHATAPP 💬',
        isBot: false,
        online: true
      };
      state.contacts.unshift(existing);
    } else if (customName) {
      existing.name = customName;
    }

    renderContactsList();
    selectContact(existing);
    elements.newChatModal.classList.add('hidden');
  }

  // -----------------------------------------------------------------
  // MAIN WORKSPACE & SOCKET CONNECTION
  // -----------------------------------------------------------------
  function launchMainWorkspace() {
    elements.authContainer.classList.add('hidden');
    elements.appWorkspace.classList.remove('hidden');

    elements.sidebarUserAvatar.src = state.currentUser.avatar;

    // Try Connect Socket.io
    connectSocket();

    // Load Contacts & Initial Setup
    fetchContacts();
  }

  function connectSocket() {
    if (typeof io === 'undefined') return;

    try {
      state.socket = io();

      state.socket.on('connect', () => {
        console.log('[Socket] Connected to backend signaling server.');
        state.socket.emit('user_online', state.currentUser);
      });

      // Real-time Carrier SMS Broadcast
      state.socket.on('carrier_sms_preview', (sms) => {
        if (sms.phone === state.targetPhone || sms.phone === state.currentUser?.phone) {
          triggerCarrierSmsToast(sms.otp);
        }
      });

      // Messaging Events
      state.socket.on('receive_message', (msg) => {
        appendIncomingMessage(msg);
      });

      state.socket.on('message_status_update', ({ messageId, status }) => {
        updateMessageStatusUI(messageId, status);
      });

      state.socket.on('user_typing', ({ senderId, typing }) => {
        if (state.activeContact && state.activeContact.id === senderId) {
          if (typing) {
            elements.typingUsername.innerText = state.activeContact.name;
            elements.typingIndicator.classList.remove('hidden');
          } else {
            elements.typingIndicator.classList.add('hidden');
          }
        }
      });

      // WebRTC Signaling Events
      state.socket.on('incoming_call', handleIncomingCallSignal);
      state.socket.on('call_accepted', handleCallAcceptedSignal);
      state.socket.on('ice_candidate', handleIceCandidateSignal);
      state.socket.on('call_rejected', handleCallRejectedSignal);
      state.socket.on('call_ended', handleCallEndedSignal);
    } catch (e) {
      state.isStandaloneMode = true;
    }
  }

  async function fetchContacts() {
    try {
      const res = await fetch('/api/contacts');
      const data = await res.json();
      if (data.success) {
        state.contacts = data.contacts.filter(c => c.phone !== state.currentUser.phone);
        renderContactsList();

        if (state.contacts.length > 0) selectContact(state.contacts[0]);
        return;
      }
    } catch (err) {
      // Fallback
    }

    state.contacts = DEFAULT_CONTACTS.filter(c => c.phone !== state.currentUser.phone);
    renderContactsList();
    if (state.contacts.length > 0) selectContact(state.contacts[0]);
  }

  function renderContactsList(contactsToRender = state.contacts) {
    elements.contactsList.innerHTML = '';

    contactsToRender.forEach(contact => {
      const item = document.createElement('div');
      item.className = `contact-item ${state.activeContact?.id === contact.id ? 'active' : ''}`;
      item.onclick = () => selectContact(contact);

      const msgs = state.messages[contact.id] || [];
      const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1].text : (contact.bio || 'Tap to chat');

      item.innerHTML = `
        <div class="contact-avatar-box">
          <img src="${contact.avatar}" class="contact-avatar" alt="${contact.name}">
          <span class="status-dot ${contact.online ? 'online' : 'offline'}"></span>
        </div>
        <div class="contact-info">
          <div class="contact-top-row">
            <span class="contact-name">${contact.name}</span>
            <span class="contact-time">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          <div class="contact-bottom-row">
            <span class="contact-last-msg">${lastMsg}</span>
          </div>
        </div>
      `;

      elements.contactsList.appendChild(item);
    });
  }

  function filterContacts() {
    const query = elements.inputSearchChats.value.toLowerCase();
    const filtered = state.contacts.filter(c => 
      c.name.toLowerCase().includes(query) || c.phone.includes(query)
    );
    renderContactsList(filtered);
  }

  function selectContact(contact) {
    state.activeContact = contact;
    renderContactsList();

    elements.chatHeaderAvatar.src = contact.avatar;
    elements.chatHeaderName.innerText = contact.name;
    elements.chatHeaderSubtitle.innerText = contact.online ? 'Online • SWHATAPP Verified' : `Offline • ${contact.phone}`;
    elements.chatHeaderStatusDot.className = `status-dot ${contact.online ? 'online' : 'offline'}`;

    renderMessages(contact.id);
  }

  // -----------------------------------------------------------------
  // CHAT MESSAGING ENGINE
  // -----------------------------------------------------------------
  function renderMessages(contactId) {
    elements.messagesContainer.querySelectorAll('.msg-wrapper').forEach(el => el.remove());
    const msgs = state.messages[contactId] || [];

    msgs.forEach(msg => {
      appendMessageToUI(msg);
    });

    scrollToBottom();
  }

  function handleSendMessage() {
    const text = elements.inputMessage.value.trim();
    if (!text || !state.activeContact) return;

    const msg = {
      id: `msg_${Date.now()}`,
      senderId: state.currentUser.id,
      senderPhone: state.currentUser.phone,
      recipientId: state.activeContact.id,
      recipientPhone: state.activeContact.phone,
      text,
      type: 'text',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'sent'
    };

    if (!state.messages[state.activeContact.id]) {
      state.messages[state.activeContact.id] = [];
    }
    state.messages[state.activeContact.id].push(msg);

    appendMessageToUI(msg);
    elements.inputMessage.value = '';
    scrollToBottom();

    // Broadcast via socket
    if (state.socket && state.socket.connected) {
      state.socket.emit('send_message', msg);
    }

    // AI Bot auto reply in Standalone Mode
    if (state.activeContact.isBot || state.activeContact.id === 'user_bot_ai') {
      elements.typingUsername.innerText = state.activeContact.name;
      elements.typingIndicator.classList.remove('hidden');

      setTimeout(() => {
        elements.typingIndicator.classList.add('hidden');
        let reply = `Hello! I received your message: "${text}". How can SWHATAPP assist you?`;
        const lower = text.toLowerCase();
        if (lower.includes('hi') || lower.includes('hello')) {
          reply = `👋 Hi ${state.currentUser.name || 'there'}! SWHATAPP supports messaging, audio notes, and HD voice & video calls!`;
        } else if (lower.includes('call') || lower.includes('video')) {
          reply = `📞 You can start a Voice or Video call anytime by clicking the Phone or Video camera button in the header!`;
        } else if (lower.includes('otp') || lower.includes('phone')) {
          reply = `🔒 SWHATAPP features real phone OTP verification with instant carrier toast notifications!`;
        }

        const botReply = {
          id: `msg_bot_${Date.now()}`,
          senderId: state.activeContact.id,
          senderPhone: state.activeContact.phone,
          recipientId: state.currentUser.id,
          recipientPhone: state.currentUser.phone,
          text: reply,
          type: 'text',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          status: 'read'
        };

        state.messages[state.activeContact.id].push(botReply);
        appendMessageToUI(botReply);
        scrollToBottom();
      }, 1000);
    }
  }

  function handleImageSelected(e) {
    const file = e.target.files[0];
    if (!file || !state.activeContact) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const mediaUrl = evt.target.result;
      const msg = {
        id: `msg_${Date.now()}`,
        senderId: state.currentUser.id,
        senderPhone: state.currentUser.phone,
        recipientId: state.activeContact.id,
        recipientPhone: state.activeContact.phone,
        text: '📷 Photo',
        type: 'image',
        mediaUrl,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        status: 'sent'
      };

      if (!state.messages[state.activeContact.id]) state.messages[state.activeContact.id] = [];
      state.messages[state.activeContact.id].push(msg);
      appendMessageToUI(msg);
      scrollToBottom();

      if (state.socket && state.socket.connected) state.socket.emit('send_message', msg);
      elements.attachPopup.classList.add('hidden');
    };
    reader.readAsDataURL(file);
  }

  function handleAudioSelected(e) {
    const file = e.target.files[0];
    if (!file || !state.activeContact) return;

    const msg = {
      id: `msg_${Date.now()}`,
      senderId: state.currentUser.id,
      senderPhone: state.currentUser.phone,
      recipientId: state.activeContact.id,
      recipientPhone: state.activeContact.phone,
      text: '🎵 Voice Note (0:15)',
      type: 'audio',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'sent'
    };

    if (!state.messages[state.activeContact.id]) state.messages[state.activeContact.id] = [];
    state.messages[state.activeContact.id].push(msg);
    appendMessageToUI(msg);
    scrollToBottom();

    if (state.socket && state.socket.connected) state.socket.emit('send_message', msg);
    elements.attachPopup.classList.add('hidden');
  }

  function appendIncomingMessage(msg) {
    const contactId = msg.senderId;
    if (!state.messages[contactId]) state.messages[contactId] = [];
    state.messages[contactId].push(msg);

    if (state.activeContact && state.activeContact.id === contactId) {
      appendMessageToUI(msg);
      scrollToBottom();
    }

    renderContactsList();
  }

  function appendMessageToUI(msg) {
    const isSent = msg.senderId === state.currentUser.id;
    const wrapper = document.createElement('div');
    wrapper.className = `msg-wrapper ${isSent ? 'sent' : 'received'}`;
    wrapper.dataset.id = msg.id;

    let contentHtml = `<p>${escapeHtml(msg.text)}</p>`;

    if (msg.type === 'image' && msg.mediaUrl) {
      contentHtml = `<img src="${msg.mediaUrl}" class="msg-media-img" alt="Attachment">`;
    } else if (msg.type === 'audio') {
      contentHtml = `
        <div class="audio-voice-note">
          <button class="audio-play-btn">
            <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
          </button>
          <div class="audio-waveform-bars">
            <span></span><span></span><span></span><span></span><span></span><span></span><span></span>
          </div>
        </div>
      `;
    }

    const ticksHtml = isSent ? `
      <svg class="status-ticks ${msg.status === 'read' ? 'read' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="20 6 9 17 4 12"></polyline>
        ${msg.status !== 'sent' ? '<polyline points="22 10 13 19 10 16"></polyline>' : ''}
      </svg>
    ` : '';

    wrapper.innerHTML = `
      <div class="msg-bubble">
        ${contentHtml}
        <div class="msg-meta">
          <span>${msg.timestamp}</span>
          ${ticksHtml}
        </div>
      </div>
    `;

    elements.messagesContainer.appendChild(wrapper);
  }

  function updateMessageStatusUI(messageId, status) {
    const msgEl = elements.messagesContainer.querySelector(`[data-id="${messageId}"]`);
    if (msgEl) {
      const ticks = msgEl.querySelector('.status-ticks');
      if (ticks) {
        if (status === 'read') ticks.classList.add('read');
      }
    }
  }

  function scrollToBottom() {
    elements.messagesContainer.scrollTop = elements.messagesContainer.scrollHeight;
  }

  function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // -----------------------------------------------------------------
  // WEBRTC VOICE & VIDEO CALLING ENGINE
  // -----------------------------------------------------------------
  async function initiateCall(callType) {
    if (!state.activeContact) return;

    state.activeCall = {
      targetUserId: state.activeContact.id,
      targetPhone: state.activeContact.phone,
      callType,
      role: 'caller'
    };

    openCallStage(state.activeContact, callType);

    try {
      const constraints = { audio: true, video: callType === 'video' };
      state.localStream = await navigator.mediaDevices.getUserMedia(constraints);
      elements.localVideo.srcObject = state.localStream;
      elements.remoteVideo.srcObject = state.localStream; // loopback feedback in local test mode

      playSyntheticRingtone();
      startCallTimer();

      if (state.socket && state.socket.connected) {
        createPeerConnection();
        state.localStream.getTracks().forEach(track => {
          state.peerConnection.addTrack(track, state.localStream);
        });

        const offer = await state.peerConnection.createOffer();
        await state.peerConnection.setLocalDescription(offer);

        state.socket.emit('call_user', {
          targetUserId: state.activeContact.id,
          targetPhone: state.activeContact.phone,
          offer,
          callType,
          callerInfo: {
            id: state.currentUser.id,
            name: state.currentUser.name,
            phone: state.currentUser.phone,
            avatar: state.currentUser.avatar
          }
        });
      }
    } catch (err) {
      console.warn('Media access warning:', err);
      startCallTimer();
    }
  }

  function handleIncomingCallSignal(data) {
    state.activeCall = {
      fromSocketId: data.fromSocketId,
      callerInfo: data.callerInfo,
      offer: data.offer,
      callType: data.callType,
      role: 'callee'
    };

    elements.incomingCallerAvatar.src = data.callerInfo.avatar;
    elements.incomingCallerName.innerText = data.callerInfo.name;
    elements.incomingCallType.innerText = `SWHATAPP HD ${data.callType === 'video' ? 'Video' : 'Voice'} Call...`;

    elements.incomingCallModal.classList.remove('hidden');
    playSyntheticRingtone();
  }

  async function acceptIncomingCall() {
    stopSyntheticRingtone();
    elements.incomingCallModal.classList.add('hidden');

    const callType = state.activeCall.callType;
    openCallStage(state.activeCall.callerInfo, callType);

    try {
      const constraints = { audio: true, video: callType === 'video' };
      state.localStream = await navigator.mediaDevices.getUserMedia(constraints);
      elements.localVideo.srcObject = state.localStream;

      if (state.socket && state.socket.connected) {
        createPeerConnection();
        state.localStream.getTracks().forEach(track => {
          state.peerConnection.addTrack(track, state.localStream);
        });

        await state.peerConnection.setRemoteDescription(new RTCSessionDescription(state.activeCall.offer));
        const answer = await state.peerConnection.createAnswer();
        await state.peerConnection.setLocalDescription(answer);

        state.socket.emit('answer_call', {
          toSocketId: state.activeCall.fromSocketId,
          answer
        });
      }

      startCallTimer();
    } catch (err) {
      console.error('Error accepting call:', err);
      closeCallStage();
    }
  }

  function declineIncomingCall() {
    stopSyntheticRingtone();
    elements.incomingCallModal.classList.add('hidden');

    if (state.activeCall && state.activeCall.fromSocketId && state.socket) {
      state.socket.emit('reject_call', { toSocketId: state.activeCall.fromSocketId });
    }
    state.activeCall = null;
  }

  async function handleCallAcceptedSignal(data) {
    stopSyntheticRingtone();
    if (state.peerConnection) {
      await state.peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer));
      startCallTimer();
    }
  }

  function handleIceCandidateSignal(data) {
    if (state.peerConnection && data.candidate) {
      state.peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate)).catch(console.error);
    }
  }

  function handleCallRejectedSignal(data) {
    stopSyntheticRingtone();
    alert(data.reason || 'Call was declined.');
    closeCallStage();
  }

  function handleCallEndedSignal() {
    stopSyntheticRingtone();
    closeCallStage();
  }

  function createPeerConnection() {
    state.peerConnection = new RTCPeerConnection(rtcConfig);

    state.peerConnection.onicecandidate = (event) => {
      if (event.candidate && state.activeCall && state.socket) {
        const targetSocket = state.activeCall.fromSocketId;
        state.socket.emit('ice_candidate', {
          targetSocketId: targetSocket,
          candidate: event.candidate
        });
      }
    };

    state.peerConnection.ontrack = (event) => {
      elements.remoteVideo.srcObject = event.streams[0];
    };
  }

  function openCallStage(user, callType) {
    elements.activeCallUserAvatar.src = user.avatar;
    elements.activeCallUserName.innerText = user.name;
    elements.activeCallTimer.innerText = 'Connecting...';

    if (callType === 'voice') {
      elements.voiceEqualizerOverlay.classList.remove('hidden');
      elements.remoteVideo.classList.add('hidden');
    } else {
      elements.voiceEqualizerOverlay.classList.add('hidden');
      elements.remoteVideo.classList.remove('hidden');
    }

    elements.activeCallModal.classList.remove('hidden');
  }

  function closeCallStage() {
    stopCallTimer();
    stopSyntheticRingtone();

    if (state.localStream) {
      state.localStream.getTracks().forEach(t => t.stop());
      state.localStream = null;
    }

    if (state.peerConnection) {
      state.peerConnection.close();
      state.peerConnection = null;
    }

    elements.activeCallModal.classList.add('hidden');
    elements.incomingCallModal.classList.add('hidden');
    state.activeCall = null;
  }

  function endCurrentCall() {
    if (state.activeCall && state.socket && state.socket.connected) {
      state.socket.emit('end_call', { toSocketId: state.activeCall.fromSocketId });
    }
    closeCallStage();
  }

  function toggleMicrophone() {
    if (state.localStream) {
      const audioTrack = state.localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        state.isMicMuted = !audioTrack.enabled;

        elements.btnToggleMic.querySelector('.mic-on').classList.toggle('hidden', state.isMicMuted);
        elements.btnToggleMic.querySelector('.mic-off').classList.toggle('hidden', !state.isMicMuted);
      }
    }
  }

  function toggleCamera() {
    if (state.localStream) {
      const videoTrack = state.localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        state.isCamOff = !videoTrack.enabled;

        elements.btnToggleCam.querySelector('.cam-on').classList.toggle('hidden', state.isCamOff);
        elements.btnToggleCam.querySelector('.cam-off').classList.toggle('hidden', !state.isCamOff);
      }
    }
  }

  async function toggleScreenShare() {
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = screenStream.getVideoTracks()[0];

      if (state.peerConnection) {
        const sender = state.peerConnection.getSenders().find(s => s.track.kind === 'video');
        if (sender) sender.replaceTrack(screenTrack);
      } else {
        elements.remoteVideo.srcObject = screenStream;
      }

      screenTrack.onended = () => {
        if (state.localStream) {
          const videoTrack = state.localStream.getVideoTracks()[0];
          if (state.peerConnection) {
            const sender = state.peerConnection.getSenders().find(s => s.track.kind === 'video');
            if (sender && videoTrack) sender.replaceTrack(videoTrack);
          } else {
            elements.remoteVideo.srcObject = state.localStream;
          }
        }
      };
    } catch (err) {
      console.log('Screen sharing cancelled');
    }
  }

  function startCallTimer() {
    state.callSeconds = 0;
    stopCallTimer();
    state.callTimerInterval = setInterval(() => {
      state.callSeconds++;
      const mins = String(Math.floor(state.callSeconds / 60)).padStart(2, '0');
      const secs = String(state.callSeconds % 60).padStart(2, '0');
      elements.activeCallTimer.innerText = `${mins}:${secs}`;
    }, 1000);
  }

  function stopCallTimer() {
    if (state.callTimerInterval) {
      clearInterval(state.callTimerInterval);
      state.callTimerInterval = null;
    }
  }

  function playSyntheticRingtone() {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();

      state.ringtoneAudio = { audioCtx, osc };
    } catch (e) {}
  }

  function stopSyntheticRingtone() {
    if (state.ringtoneAudio) {
      try {
        state.ringtoneAudio.osc.stop();
        state.ringtoneAudio.audioCtx.close();
      } catch (e) {}
      state.ringtoneAudio = null;
    }
  }

  // Run Initialization on DOM Ready
  document.addEventListener('DOMContentLoaded', init);

})();
