const socket = io();

// -- DOM Elements --
const homePage = document.getElementById('home-page');
const chatPage = document.getElementById('chat-page');
const enterChatBtn = document.getElementById('enter-chat-btn');
const exitBtn = document.getElementById('exit-btn');
const homeUserCount = document.getElementById('home-user-count');
const chatUserCount = document.getElementById('chat-user-count');

// Video Elements
const localVideo = document.getElementById('local-video');
const remoteVideo = document.getElementById('remote-video');
const nextBtn = document.getElementById('next-btn');
const stopBtn = document.getElementById('stop-btn');
const statusText = document.getElementById('status-text');
const loader = document.getElementById('loader');

// WebRTC Vars
let localStream;
let peerConnection;
let currentPartnerId;
const rtcConfig = {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
};

// --- 1. HOME PAGE LOGIC ---

// Listen for global user count updates
socket.on('user_count', (count) => {
    homeUserCount.innerText = count + ' Online';
    chatUserCount.innerText = count + ' Online';
});

// Enter Chat Button
enterChatBtn.addEventListener('click', async () => {
    try {
        // Request Camera Permission immediately
        localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        localVideo.srcObject = localStream;

        // Switch Views
        homePage.classList.add('hidden');
        chatPage.classList.remove('hidden');

        // Start Searching automatically
        findPartner();

    } catch (err) {
        alert("Camera access is required to start chatting.");
        console.error(err);
    }
});

// Exit Chat Button
exitBtn.addEventListener('click', () => {
    stopChat();
    
    // Switch Views
    chatPage.classList.add('hidden');
    homePage.classList.remove('hidden');
});

// --- 2. CHAT LOGIC ---

function findPartner() {
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }
    
    // Reset Remote Video
    remoteVideo.srcObject = null;
    
    // UI Updates
    loader.style.display = 'flex';
    statusText.innerText = "Searching for a stranger...";
    nextBtn.disabled = true;
    stopBtn.disabled = false;

    socket.emit('find_partner');
}

function stopChat() {
    // Stop Webcam
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    // Close Connection
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }
    socket.emit('disconnect_manual'); // Optional: tell server we left
}

nextBtn.addEventListener('click', findPartner);

stopBtn.addEventListener('click', () => {
    // Just stop the current connection, don't leave the page
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }
    remoteVideo.srcObject = null;
    statusText.innerText = "Stopped. Click Next to find someone.";
    loader.style.display = 'flex'; // Show overlay
    stopBtn.disabled = true;
    nextBtn.disabled = false;
});

// --- 3. SOCKET EVENTS ---

socket.on('match_found', async ({ partnerId, initiator }) => {
    currentPartnerId = partnerId;
    statusText.innerText = "Stranger found! Connecting...";
    
    createPeerConnection();

    if (initiator) {
        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);
        socket.emit('signal', { target: partnerId, type: 'offer', payload: offer });
    }
});

socket.on('signal', async ({ sender, type, payload }) => {
    if (!peerConnection) return;

    if (type === 'offer') {
        await peerConnection.setRemoteDescription(payload);
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        socket.emit('signal', { target: sender, type: 'answer', payload: answer });
    } else if (type === 'answer') {
        await peerConnection.setRemoteDescription(payload);
    } else if (type === 'candidate') {
        await peerConnection.addIceCandidate(payload);
    }
});

// --- 4. WEBRTC SETUP ---

function createPeerConnection() {
    peerConnection = new RTCPeerConnection(rtcConfig);

    // Add local tracks
    localStream.getTracks().forEach(track => {
        peerConnection.addTrack(track, localStream);
    });

    // Handle remote tracks
    peerConnection.ontrack = (event) => {
        remoteVideo.srcObject = event.streams[0];
        loader.style.display = 'none'; // Hide loader when video arrives
        nextBtn.disabled = false;
    };

    // Handle ICE candidates
    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('signal', { target: currentPartnerId, type: 'candidate', payload: event.candidate });
        }
    };
}