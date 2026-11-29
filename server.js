"use strict";

/* =====================================================
   VIGGO AI SERVER
   EXPRESS + GOOGLE GEMINI + GOOGLE SEARCH
===================================================== */

const express = require("express");
const cors = require("cors");
const { GoogleGenAI } = require("@google/genai");

/* =====================================================
   APP & CONFIG
===================================================== */

const app = express();
const PORT = process.env.PORT || 10000;
const API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
const PRIMARY_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const FALLBACK_MODELS = [PRIMARY_MODEL, "gemini-2.5-flash", "gemini-2.0-flash"].filter(
    (model, idx, arr) => model && arr.indexOf(model) === idx
);

const ai = API_KEY ? new GoogleGenAI({ apiKey: API_KEY }) : null;
console.log(`Gemini API: ${ai ? "CONFIGURED" : "NOT CONFIGURED"} | Models: ${FALLBACK_MODELS.join(", ")}`);

/* =====================================================
   MIDDLEWARE
===================================================== */

app.use(
    cors({
        origin: "*",
        methods: ["GET", "POST", "OPTIONS"],
        allowedHeaders: ["Content-Type"]
    })
);

app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ limit: "100mb", extended: true }));

/* =====================================================
   HEALTH & STATUS ROUTES
===================================================== */

app.get("/", (req, res) => {
    res.json({
        status: "online",
        message: "Viggo AI Server is running.",
        model: PRIMARY_MODEL,
        apiConfigured: Boolean(ai),
        realTimeSearch: true
    });
});

app.get("/health", (req, res) => {
    res.json({
        status: "healthy",
        server: "Viggo AI",
        model: PRIMARY_MODEL,
        apiConfigured: Boolean(ai),
        realTimeSearch: true,
        serverTime: new Date().toISOString()
    });
});

/* =====================================================
   INDIA DATE / TIME HELPERS
===================================================== */

function getIndiaDateTime() {
    const now = new Date();
    const date = now.toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    });
    const time = now.toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true
    });
    return { date, time };
}

function detectDateTimeQuestion(message) {
    const text = String(message || "").toLowerCase().trim();

    const datePatterns = [
        "date", "today date", "today's date", "todays date",
        "what date", "what is the date", "what's the date", "which date",
        "தேதி", "இன்றைய தேதி", "இன்று என்ன தேதி", "இன்னைக்கு என்ன தேதி"
    ];

    const timePatterns = [
        "time", "current time", "what time", "what is the time",
        "what's the time", "tell me the time", "now time", "current date and time",
        "நேரம்", "இப்போ நேரம்", "இப்போது நேரம்", "என்ன நேரம்", "இப்ப என்ன நேரம்"
    ];

    return {
        asksDate: datePatterns.some((p) => text.includes(p)),
        asksTime: timePatterns.some((p) => text.includes(p))
    };
}

function getDateTimeReply(message) {
    const { asksDate, asksTime } = detectDateTimeQuestion(message);
    if (!asksDate && !asksTime) return null;

    const { date, time } = getIndiaDateTime();
    if (asksDate && !asksTime) return date;
    if (asksTime && !asksDate) return time;
    return `Date: ${date}\nTime: ${time}`;
}

/* =====================================================
   SYSTEM PROMPT & RESPONSE PARSERS
===================================================== */

function getSystemPrompt(language) {
    return `
You are Viggo AI, a helpful, friendly, and concise AI assistant.

Rules:
1. Answer directly, clearly, and concisely.
2. Use Google Search for current, latest, recent, live, or real-world facts, news, exams, or official announcements.
3. Base factual claims on reliable sources when Google Search returns results.
4. Do not append extra date/time lines unless asked.
5. Respond in the user's selected language when appropriate (${language || "en-IN"}).
`.trim();
}

function extractText(response) {
    if (!response) return "";
    if (typeof response.text === "string") return response.text;
    if (typeof response.text === "function") {
        try {
            return response.text() || "";
        } catch (err) {
            console.error("Text extraction error:", err);
        }
    }
    const parts = response?.candidates?.[0]?.content?.parts;
    return Array.isArray(parts) ? parts.map((p) => p.text || "").join("") : "";
}

function extractSources(response) {
    const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const seen = new Set();
    const sources = [];

    for (const chunk of chunks) {
        const uri = chunk?.web?.uri;
        if (uri && !seen.has(uri)) {
            seen.add(uri);
            sources.push({
                title: chunk.web.title || "Web source",
                url: uri
            });
        }
        if (sources.length >= 10) break;
    }
    return sources;
}

const GOOGLE_SEARCH_TOOL = { googleSearch: {} };

async function generateWithFallback(contents, language) {
    let lastError = null;

    for (const modelName of FALLBACK_MODELS) {
        try {
            const response = await ai.models.generateContent({
                model: modelName,
                contents,
                config: {
                    systemInstruction: getSystemPrompt(language),
                    tools: [GOOGLE_SEARCH_TOOL]
                }
            });
            const reply = extractText(response).trim();
            if (reply) {
                return { reply, sources: extractSources(response), modelUsed: modelName };
            }
        } catch (err) {
            lastError = err;
            console.error(`Model ${modelName} failed:`, err?.message || err);
        }
    }

    throw lastError || new Error("All Gemini models failed to generate a response.");
}

/* =====================================================
   CHAT ROUTE
===================================================== */

app.post("/chat", async (req, res) => {
    try {
        const { message, language, file, media } = req.body || {};
        const uploadedFile = file || media;

        if (!message && !uploadedFile) {
            return res.status(400).json({ error: "Message is required." });
        }

        if (message && !uploadedFile) {
            const specialReply = getDateTimeReply(message);
            if (specialReply !== null) {
                return res.json({ reply: specialReply, sources: [] });
            }
        }

        if (!ai) {
            return res.status(500).json({ error: "Gemini API key is not configured." });
        }

        let contents;
        if (uploadedFile) {
            if (!uploadedFile.data) {
                return res.status(400).json({ error: "Uploaded file missing data." });
            }

            const rawData = String(uploadedFile.data);
            const dataUrlMatch = rawData.match(/^data:([^;]+);base64,(.+)$/);
            const mimeType = dataUrlMatch ? dataUrlMatch[1] : uploadedFile.type || "application/octet-stream";
            const base64Data = dataUrlMatch ? dataUrlMatch[2] : rawData;

            const promptText =
                message ||
                `Please analyze this uploaded file (${uploadedFile.name || "file"}) and explain it clearly.`;

            contents = [
                { inlineData: { mimeType, data: base64Data } },
                { text: promptText }
            ];
        } else {
            contents = String(message);
        }

        const { reply, sources, modelUsed } = await generateWithFallback(contents, language);
        return res.json({ reply, sources, model: modelUsed });
    } catch (error) {
        console.error("VIGGO AI CHAT ERROR:", error);
        return res.status(500).json({
            error: error?.message || "Internal server error.",
            message: "Viggo AI could not process the request."
        });
    }
});

/* =====================================================
   404 & START
===================================================== */

app.use((req, res) => {
    res.status(404).json({ error: "Route not found.", path: req.path });
});

app.listen(PORT, () => {
    console.log("=================================");
    console.log("VIGGO AI SERVER ONLINE");
    console.log(`PORT: ${PORT} | PRIMARY MODEL: ${PRIMARY_MODEL} | API KEY: ${ai ? "CONFIGURED" : "NOT CONFIGURED"}`);
    console.log("=================================");
});
