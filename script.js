"use strict";

(() => {
    const API_URL = "https://ai-tool-2-zpul.onrender.com/chat";
    const STORAGE_CHATS_KEY = "viggoChats";
    const STORAGE_SPEAKER_KEY = "viggoSpeakerEnabled";
    const STORAGE_LANG_KEY = "viggoLanguage";
    const STORAGE_VOICE_GENDER_KEY = "viggoVoiceGender";

    const get = (id) => document.getElementById(id);

    const sidebar = get("sidebar");
    const openSidebar = get("openSidebar");
    const closeSidebar = get("closeSidebar");
    const newChat = get("newChat");
    const searchChat = get("searchChat");
    const chatHistory = get("chatHistory");
    const conversation = get("conversation");

    const moreBtn = get("moreBtn");
    const moreMenu = get("moreMenu");
    const voiceMenuBtn = get("voiceMenuBtn");
    const languageBtn = get("languageBtn");
    const selectChatsBtn = get("selectChatsBtn");
    const deleteSelectedBtn = get("deleteSelectedBtn");
    const clearChatBtn = get("clearChatBtn");
    const shareBtn = get("shareBtn");

    const voiceModal = get("voiceModal");
    const closeVoice = get("closeVoice");
    const voiceSelect = get("voiceSelect");
    const voiceGender = get("voiceGender");
    const startVoice = get("startVoice");

    const languageModal = get("languageModal");
    const closeLanguage = get("closeLanguage");
    const languageSelect = get("languageSelect");
    const saveLanguage = get("saveLanguage");

    const messageInput = get("message");
    const sendBtn = get("send");
    const micBtn = get("mic");

    /* Plus Menu & File Inputs */
    const plusBtn = get("plusBtn");
    const plusMenu = get("plusMenu");
    const cameraBtn = get("cameraBtn");
    const photoBtn = get("photoBtn");
    const videoBtn = get("videoBtn");
    const fileBtn = get("fileBtn");

    const cameraInput = get("cameraInput");
    const photoInput = get("photoInput");
    const videoInput = get("videoInput");
    const fileInput = get("fileInput");

    let chats = [];
    let currentChatId = null;
    let attachedFile = null;
    let recognition = null;
    let isListening = false;
    let isSending = false;
    let selectionMode = false;
    let selectedChatIds = new Set();

    let speakerEnabled = localStorage.getItem(STORAGE_SPEAKER_KEY) !== "false";
    let selectedLanguage = localStorage.getItem(STORAGE_LANG_KEY) || "ta-IN";
    let selectedVoiceGender = localStorage.getItem(STORAGE_VOICE_GENDER_KEY) || "female";

    function saveChats() {
        try {
            localStorage.setItem(STORAGE_CHATS_KEY, JSON.stringify(chats));
        } catch (err) {
            console.error("Failed to save chats to localStorage:", err);
        }
    }

    function loadChats() {
        try {
            const saved = localStorage.getItem(STORAGE_CHATS_KEY);
            const parsed = saved ? JSON.parse(saved) : [];
            chats = Array.isArray(parsed) ? parsed : [];
        } catch (err) {
            console.error("Failed to parse saved chats:", err);
            chats = [];
        }
    }

    function createId() {
        return Date.now().toString(36) + Math.random().toString(36).substring(2, 10);
    }

    function createChat() {
        return { id: createId(), title: "New Chat", pinned: false, messages: [] };
    }

    function getCurrentChat() {
        return chats.find((c) => c.id === currentChatId);
    }

    function ensureChat() {
        if (!chats.length) {
            const chat = createChat();
            chats.push(chat);
            currentChatId = chat.id;
            saveChats();
        }
        if (!currentChatId || !getCurrentChat()) {
            currentChatId = chats[0].id;
        }
        return getCurrentChat();
    }

    function autoResizeTextarea() {
        if (!messageInput) return;
        messageInput.style.height = "auto";
        messageInput.style.height = `${Math.min(messageInput.scrollHeight, 140)}px`;
    }

    function showNotice(text) {
        if (!conversation) return;
        const notice = document.createElement("div");
        notice.className = "system-notice";
        notice.textContent = text;
        notice.style.cssText = "font-size:12px;opacity:0.8;text-align:center;margin:6px 0;";
        conversation.appendChild(notice);
        conversation.scrollTop = conversation.scrollHeight;
        setTimeout(() => notice.remove(), 2500);
    }

    /* MORE MENU & MODALS */
    function closeMoreMenu() {
        moreMenu?.classList.remove("show");
        moreBtn?.setAttribute("aria-expanded", "false");
        moreMenu?.setAttribute("aria-hidden", "true");
    }

    function openModal(modal) {
        if (!modal) return;
        modal.classList.add("show");
        modal.setAttribute("aria-hidden", "false");
    }

    function closeModal(modal) {
        if (!modal) return;
        modal.classList.remove("show");
        modal.setAttribute("aria-hidden", "true");
    }

    moreBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        closePlusMenu();
        const isOpen = moreMenu?.classList.toggle("show");
        moreBtn.setAttribute("aria-expanded", String(Boolean(isOpen)));
        moreMenu?.setAttribute("aria-hidden", String(!isOpen));
    });

    document.addEventListener("click", (e) => {
        if (!moreMenu?.contains(e.target) && e.target !== moreBtn) {
            closeMoreMenu();
        }
        if (!plusMenu?.contains(e.target) && e.target !== plusBtn) {
            closePlusMenu();
        }
    });

    voiceMenuBtn?.addEventListener("click", () => {
        closeMoreMenu();
        if (voiceSelect) voiceSelect.value = selectedLanguage;
        if (voiceGender) voiceGender.value = selectedVoiceGender;
        openModal(voiceModal);
    });

    closeVoice?.addEventListener("click", () => closeModal(voiceModal));
    voiceModal?.addEventListener("click", (e) => {
        if (e.target === voiceModal) closeModal(voiceModal);
    });

    startVoice?.addEventListener("click", () => {
        if (voiceSelect) selectedLanguage = voiceSelect.value;
        if (voiceGender) selectedVoiceGender = voiceGender.value;
        if (languageSelect) languageSelect.value = selectedLanguage;
        localStorage.setItem(STORAGE_LANG_KEY, selectedLanguage);
        localStorage.setItem(STORAGE_VOICE_GENDER_KEY, selectedVoiceGender);
        speakerEnabled = true;
        localStorage.setItem(STORAGE_SPEAKER_KEY, "true");
        updateSpeakerButtons();
        closeModal(voiceModal);
        speakText(selectedLanguage.startsWith("ta") ? "குரல் அமைப்பு சேமிக்கப்பட்டது" : "Voice settings saved");
        showNotice("Voice settings saved");
    });

    languageBtn?.addEventListener("click", () => {
        closeMoreMenu();
        if (languageSelect) languageSelect.value = selectedLanguage;
        openModal(languageModal);
    });

    closeLanguage?.addEventListener("click", () => closeModal(languageModal));
    languageModal?.addEventListener("click", (e) => {
        if (e.target === languageModal) closeModal(languageModal);
    });

    saveLanguage?.addEventListener("click", () => {
        if (languageSelect) selectedLanguage = languageSelect.value;
        if (voiceSelect) voiceSelect.value = selectedLanguage;
        localStorage.setItem(STORAGE_LANG_KEY, selectedLanguage);
        closeModal(languageModal);
        showNotice(`Language set to ${selectedLanguage}`);
    });

    selectChatsBtn?.addEventListener("click", () => {
        closeMoreMenu();
        selectionMode = !selectionMode;
        if (!selectionMode) selectedChatIds.clear();
        sidebar?.classList.add("open");
        renderHistory();
        showNotice(selectionMode ? "Select chats to delete" : "Selection cancelled");
    });

    deleteSelectedBtn?.addEventListener("click", () => {
        closeMoreMenu();
        if (!selectedChatIds.size) {
            selectionMode = true;
            sidebar?.classList.add("open");
            renderHistory();
            showNotice("Tap chats first to select them");
            return;
        }
        chats = chats.filter((c) => !selectedChatIds.has(c.id));
        if (!chats.some((c) => c.id === currentChatId)) {
            currentChatId = chats.length ? chats[0].id : null;
        }
        selectedChatIds.clear();
        selectionMode = false;
        saveChats();
        ensureChat();
        renderHistory();
        renderConversation();
        showNotice("Selected chats deleted");
    });

    clearChatBtn?.addEventListener("click", () => {
        closeMoreMenu();
        const chat = ensureChat();
        chat.messages = [];
        chat.title = "New Chat";
        saveChats();
        renderHistory();
        renderConversation();
        showNotice("Current chat cleared");
    });

    shareBtn?.addEventListener("click", async () => {
        const chat = getCurrentChat();
        const formatted = (chat?.messages || [])
            .map((m) => `${m.role === "assistant" ? "Viggo AI" : "You"}: ${m.text || "[Media]"}`)
            .join("\n\n");
        if (!formatted) {
            showNotice("Nothing to share yet");
            return;
        }
        try {
            if (navigator.share) {
                await navigator.share({ title: chat.title || "Viggo AI Chat", text: formatted });
            } else {
                await navigator.clipboard.writeText(formatted);
                showNotice("Chat copied to clipboard to share!");
            }
        } catch (err) {
            if (err?.name !== "AbortError") console.error("Share failed:", err);
        }
    });

    /* SPEECH SYNTHESIS */
    function pickVoiceForLanguage(lang) {
        if (!("speechSynthesis" in window)) return null;
        const voices = window.speechSynthesis.getVoices() || [];
        const langMatches = voices.filter((v) => v.lang?.toLowerCase().startsWith(lang.split("-")[0].toLowerCase()));
        if (!langMatches.length) return null;
        const genderHints = selectedVoiceGender === "male"
            ? ["male", "rishi", "prabhat", "valluvar"]
            : ["female", "heera", "aditi", "kavya", "shruti"];
        return (
            langMatches.find((v) => genderHints.some((h) => v.name.toLowerCase().includes(h))) ||
            langMatches[0]
        );
    }

    function speakText(text) {
        if (!speakerEnabled || !("speechSynthesis" in window) || !text) return;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = selectedLanguage;
        const chosenVoice = pickVoiceForLanguage(selectedLanguage);
        if (chosenVoice) utterance.voice = chosenVoice;
        window.speechSynthesis.speak(utterance);
    }

    function updateSpeakerButtons() {
        const buttons = document.querySelectorAll(".speaker-toggle-btn");
        buttons.forEach((btn) => {
            btn.textContent = speakerEnabled ? "🔊 Speaker ON" : "🔇 Speaker OFF";
            btn.classList.toggle("speaker-active", speakerEnabled);
        });
    }

    function toggleSpeaker(text) {
        speakerEnabled = !speakerEnabled;
        localStorage.setItem(STORAGE_SPEAKER_KEY, String(speakerEnabled));
        updateSpeakerButtons();

        if (speakerEnabled) {
            speakText(text);
        } else if ("speechSynthesis" in window) {
            window.speechSynthesis.cancel();
        }
    }

    async function copyMessageText(text) {
        try {
            await navigator.clipboard.writeText(text || "");
            showNotice("Copied to clipboard!");
        } catch (err) {
            console.error("Failed to copy text:", err);
        }
    }

    /* SPEECH RECOGNITION (MOBILE MIC SUPPORT) */
    function setMicVisualState(active) {
        isListening = active;
        if (!micBtn) return;
        micBtn.style.color = active ? "#1683ff" : "#ffffff";
        micBtn.style.background = active ? "#0a1829" : "#1b1b1b";
    }

    function setupSpeechRecognition() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            console.warn("Speech Recognition not supported in this browser.");
            return;
        }

        recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onstart = () => setMicVisualState(true);

        recognition.onresult = (e) => {
            const transcript = e.results?.[0]?.[0]?.transcript || "";
            if (messageInput && transcript) {
                messageInput.value = messageInput.value
                    ? `${messageInput.value} ${transcript}`
                    : transcript;
                autoResizeTextarea();
            }
        };

        recognition.onerror = (err) => {
            console.error("Speech recognition error:", err);
            setMicVisualState(false);
        };

        recognition.onend = () => setMicVisualState(false);
    }

    setupSpeechRecognition();

    micBtn?.addEventListener("click", () => {
        if (!recognition) {
            showNotice("Microphone is not supported on this browser or requires HTTPS.");
            return;
        }
        if (isListening) {
            recognition.stop();
        } else {
            recognition.lang = selectedLanguage;
            try {
                recognition.start();
            } catch (e) {
                console.error("Mic start error:", e);
            }
        }
    });

    /* PLUS MENU & FILE HANDLERS */
    function closePlusMenu() {
        plusMenu?.classList.remove("show");
        plusBtn?.setAttribute("aria-expanded", "false");
        plusMenu?.setAttribute("aria-hidden", "true");
    }

    plusBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        closeMoreMenu();
        const isOpen = plusMenu?.classList.toggle("show");
        plusBtn.setAttribute("aria-expanded", String(Boolean(isOpen)));
        plusMenu?.setAttribute("aria-hidden", String(!isOpen));
    });

    const fileTriggerMap = [
        [cameraBtn, cameraInput],
        [photoBtn, photoInput],
        [videoBtn, videoInput],
        [fileBtn, fileInput]
    ];

    fileTriggerMap.forEach(([btn, input]) => {
        btn?.addEventListener("click", (e) => {
            e.stopPropagation();
            closePlusMenu();
            input?.click();
        });

        input?.addEventListener("change", () => {
            if (input.files && input.files[0]) {
                attachedFile = input.files[0];
                if (messageInput) {
                    messageInput.placeholder = `Attached: ${attachedFile.name}`;
                }
            }
            input.value = "";
        });
    });

    function fileToDataURL(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(reader.error);

            if (!file.type.startsWith("image/")) {
                reader.onload = () => resolve(reader.result);
                reader.readAsDataURL(file);
                return;
            }

            reader.onload = (e) => {
                const img = new Image();
                img.onerror = () => reject(new Error("Failed to load image for compression."));
                img.onload = () => {
                    const MAX_WIDTH = 800;
                    const scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
                    const canvas = document.createElement("canvas");
                    canvas.width = Math.round(img.width * scale);
                    canvas.height = Math.round(img.height * scale);

                    const ctx = canvas.getContext("2d");
                    if (!ctx) {
                        reject(new Error("Canvas context unavailable."));
                        return;
                    }
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    resolve(canvas.toDataURL("image/jpeg", 0.75));
                };
                img.src = e.target.result;
            };

            reader.readAsDataURL(file);
        });
    }

    /* THINKING INDICATOR */
    function showThinkingIndicator() {
        if (!conversation || get("thinkingIndicator")) return;
        const wrapper = document.createElement("div");
        wrapper.className = "message ai thinking-wrapper";
        wrapper.id = "thinkingIndicator";

        const content = document.createElement("div");
        content.className = "message-content";

        const bubble = document.createElement("div");
        bubble.className = "message-bubble thinking-bubble";
        bubble.innerHTML = `🤔 Viggo AI is thinking... <span class="dots"><span>.</span><span>.</span><span>.</span></span>`;

        content.appendChild(bubble);
        wrapper.appendChild(content);
        conversation.appendChild(wrapper);
        conversation.scrollTop = conversation.scrollHeight;
    }

    function removeThinkingIndicator() {
        get("thinkingIndicator")?.remove();
    }

    /* RENDER MESSAGES */
    function addMessageToUI(msg) {
        if (!conversation) return;

        const role = msg.role === "assistant" ? "assistant" : "user";
        const wrapper = document.createElement("div");
        wrapper.className = role === "user" ? "message user" : "message ai";

        const content = document.createElement("div");
        content.className = "message-content";

        const bubble = document.createElement("div");
        bubble.className = "message-bubble";

        const hasImage = Boolean(msg.media?.data && msg.media?.type?.startsWith("image/"));
        if (hasImage) {
            const img = document.createElement("img");
            img.src = msg.media.data;
            img.alt = msg.media.name || "Uploaded image";
            img.style.maxWidth = "100%";
            img.style.borderRadius = "10px";
            img.style.display = "block";
            bubble.appendChild(img);
        }

        if (msg.text) {
            const textEl = document.createElement("div");
            textEl.textContent = msg.text;
            if (hasImage) textEl.style.marginTop = "8px";
            bubble.appendChild(textEl);
        }

        content.appendChild(bubble);

        if (role === "assistant") {
            const actionsDiv = document.createElement("div");
            actionsDiv.className = "message-actions";

            const copyBtn = document.createElement("button");
            copyBtn.type = "button";
            copyBtn.className = "action-btn";
            copyBtn.textContent = "📋 Copy";
            copyBtn.addEventListener("click", () => copyMessageText(msg.text));

            const likeBtn = document.createElement("button");
            likeBtn.type = "button";
            likeBtn.className = `action-btn ${msg.liked ? "liked" : ""}`;
            likeBtn.textContent = msg.liked ? "❤️ Liked" : "🤍 Like";
            likeBtn.addEventListener("click", () => {
                msg.liked = !msg.liked;
                saveChats();
                likeBtn.textContent = msg.liked ? "❤️ Liked" : "🤍 Like";
                likeBtn.classList.toggle("liked", Boolean(msg.liked));
            });

            const speakerBtn = document.createElement("button");
            speakerBtn.type = "button";
            speakerBtn.className = `action-btn speaker-toggle-btn ${speakerEnabled ? "speaker-active" : ""}`;
            speakerBtn.textContent = speakerEnabled ? "🔊 Speaker ON" : "🔇 Speaker OFF";
            speakerBtn.addEventListener("click", () => toggleSpeaker(msg.text));

            actionsDiv.appendChild(copyBtn);
            actionsDiv.appendChild(likeBtn);
            actionsDiv.appendChild(speakerBtn);
            content.appendChild(actionsDiv);
        }

        wrapper.appendChild(content);
        conversation.appendChild(wrapper);
    }

    function renderConversation() {
        if (!conversation) return;
        conversation.innerHTML = "";
        const chat = getCurrentChat();
        if (!chat) return;
        chat.messages.forEach(addMessageToUI);
        conversation.scrollTop = conversation.scrollHeight;
    }

    function renderHistory() {
        if (!chatHistory) return;
        chatHistory.innerHTML = "";

        const query = searchChat?.value ? searchChat.value.trim().toLowerCase() : "";
        const sortedChats = [...chats].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
        const filtered = sortedChats.filter(
            (c) => !query || (c.title && c.title.toLowerCase().includes(query))
        );

        filtered.forEach((chat) => {
            const item = document.createElement("div");
            const isSelected = selectedChatIds.has(chat.id);
            item.className = `history-item ${chat.id === currentChatId ? "active" : ""} ${isSelected ? "selected" : ""}`;

            if (selectionMode) {
                const checkbox = document.createElement("input");
                checkbox.type = "checkbox";
                checkbox.checked = isSelected;
                checkbox.style.marginRight = "8px";
                checkbox.addEventListener("click", (e) => e.stopPropagation());
                checkbox.addEventListener("change", () => {
                    if (checkbox.checked) selectedChatIds.add(chat.id);
                    else selectedChatIds.delete(chat.id);
                    item.classList.toggle("selected", checkbox.checked);
                });
                item.appendChild(checkbox);
            }

            const titleSpan = document.createElement("span");
            titleSpan.className = "history-title-text";
            titleSpan.textContent = `${chat.pinned ? "📌 " : ""}${chat.title || "New Chat"}`;

            const actionsDiv = document.createElement("div");
            actionsDiv.className = "history-actions";

            const pinBtn = document.createElement("button");
            pinBtn.type = "button";
            pinBtn.className = `history-action-btn pin-btn ${chat.pinned ? "pinned" : ""}`;
            pinBtn.textContent = "📌";
            pinBtn.title = chat.pinned ? "Unpin Chat" : "Pin Chat";
            pinBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                chat.pinned = !chat.pinned;
                saveChats();
                renderHistory();
            });

            const deleteBtn = document.createElement("button");
            deleteBtn.type = "button";
            deleteBtn.className = "history-action-btn delete-btn";
            deleteBtn.textContent = "🗑️";
            deleteBtn.title = "Delete Chat";
            deleteBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                selectedChatIds.delete(chat.id);
                chats = chats.filter((c) => c.id !== chat.id);
                if (currentChatId === chat.id) {
                    currentChatId = chats.length ? chats[0].id : null;
                }
                saveChats();
                ensureChat();
                renderHistory();
                renderConversation();
            });

            actionsDiv.appendChild(pinBtn);
            actionsDiv.appendChild(deleteBtn);

            item.appendChild(titleSpan);
            item.appendChild(actionsDiv);

            item.addEventListener("click", () => {
                if (selectionMode) {
                    if (selectedChatIds.has(chat.id)) selectedChatIds.delete(chat.id);
                    else selectedChatIds.add(chat.id);
                    renderHistory();
                    return;
                }
                currentChatId = chat.id;
                renderHistory();
                renderConversation();
                sidebar?.classList.remove("open");
            });

            chatHistory.appendChild(item);
        });
    }

    openSidebar?.addEventListener("click", () => sidebar?.classList.add("open"));
    closeSidebar?.addEventListener("click", () => sidebar?.classList.remove("open"));

    newChat?.addEventListener("click", () => {
        const chat = createChat();
        chats.unshift(chat);
        currentChatId = chat.id;
        attachedFile = null;
        if (messageInput) {
            messageInput.value = "";
            messageInput.placeholder = "Message Viggo AI...";
            autoResizeTextarea();
        }
        saveChats();
        renderHistory();
        renderConversation();
        sidebar?.classList.remove("open");
    });

    searchChat?.addEventListener("input", renderHistory);

    /* SEND MESSAGE WITH FIXED FILE & MEDIA PAYLOAD */
    async function sendMessage() {
        if (isSending) return;

        const text = messageInput?.value.trim() || "";
        const currentFile = attachedFile;
        if (!text && !currentFile) return;

        isSending = true;
        if (sendBtn) sendBtn.disabled = true;

        const chat = ensureChat();
        let mediaPayload = null;

        if (currentFile) {
            try {
                const dataUrl = await fileToDataURL(currentFile);
                mediaPayload = {
                    name: currentFile.name,
                    type: currentFile.type,
                    data: dataUrl
                };
            } catch (err) {
                console.error("Error reading file:", err);
                showNotice("Could not read the attached file.");
            }
        }

        const userMessageText =
            text ||
            (currentFile
                ? `Please analyze this uploaded file (${currentFile.name}) and give me a detailed explanation about it.`
                : "");

        chat.messages.push({ role: "user", text: userMessageText, media: mediaPayload });

        if (chat.title === "New Chat") {
            const titleSource = text || currentFile?.name || "New Chat";
            chat.title = titleSource.length > 25 ? `${titleSource.substring(0, 25)}...` : titleSource;
        }

        if (messageInput) {
            messageInput.value = "";
            messageInput.placeholder = "Message Viggo AI...";
            autoResizeTextarea();
        }
        attachedFile = null;

        saveChats();
        renderHistory();
        renderConversation();
        showThinkingIndicator();

        try {
            const requestBody = {
                message: userMessageText,
                history: chat.messages,
                language: selectedLanguage,
                file: mediaPayload,
                media: mediaPayload
            };

            const res = await fetch(API_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(requestBody)
            });

            removeThinkingIndicator();
            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const data = await res.json();
            const reply = data.reply || data.message || "I've processed your request!";

            chat.messages.push({ role: "assistant", text: reply, liked: false });
            saveChats();
            renderHistory();
            renderConversation();

            if (speakerEnabled) speakText(reply);
        } catch (err) {
            console.error("Send message error:", err);
            removeThinkingIndicator();
            chat.messages.push({
                role: "assistant",
                text: "Error connecting to server or processing your request. Please check your network and try again.",
                liked: false
            });
            saveChats();
            renderHistory();
            renderConversation();
        } finally {
            isSending = false;
            if (sendBtn) sendBtn.disabled = false;
        }
    }

    sendBtn?.addEventListener("click", sendMessage);

    messageInput?.addEventListener("input", autoResizeTextarea);
    messageInput?.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    if ("speechSynthesis" in window) {
        window.speechSynthesis.getVoices();
    }

    loadChats();
    ensureChat();
    renderHistory();
    renderConversation();
})();
