const express = require('express');
const axios = require('axios');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// ─── GET: Supported Languages ─────────────────────────────────────────────────
app.get('/api/languages', async (req, res) => {
  try {
    if (!GOOGLE_API_KEY) {
      return res.status(500).json({ error: 'Google API key not configured. Please set GOOGLE_API_KEY in your .env file.' });
    }

    const response = await axios.get(
      `https://translation.googleapis.com/language/translate/v2/languages`,
      {
        params: {
          key: GOOGLE_API_KEY,
          target: 'en',
        },
      }
    );

    const languages = response.data.data.languages;
    res.json({ languages });
  } catch (err) {
    console.error('Language fetch error:', err.response?.data || err.message);
    res.status(500).json({
      error: err.response?.data?.error?.message || 'Failed to fetch languages.',
    });
  }
});

// ─── POST: Translate Text ──────────────────────────────────────────────────────
app.post('/api/translate', async (req, res) => {
  const { text, sourceLang, targetLang } = req.body;

  if (!text || !targetLang) {
    return res.status(400).json({ error: 'Missing required fields: text and targetLang.' });
  }

  // Helper function for MyMemory fallback
  const runFallback = async (primaryErrorMsg) => {
    try {
      const fromLang = (sourceLang === 'auto' || !sourceLang) ? 'autodetect' : sourceLang;
      const langpair = `${fromLang}|${targetLang}`;
      
      const response = await axios.get(
        `https://api.mymemory.translated.net/get`,
        {
          params: {
            q: text,
            langpair: langpair
          }
        }
      );
      
      const responseData = response.data.responseData;
      if (responseData && responseData.translatedText) {
        return res.json({
          translatedText: responseData.translatedText,
          detectedSourceLanguage: response.data.matches?.[0]?.source || sourceLang,
          apiUsed: 'MyMemory (Fallback)'
        });
      } else {
        throw new Error(response.data.responseDetails || 'MyMemory translation failed');
      }
    } catch (fallbackErr) {
      console.error('All translation APIs failed:', fallbackErr.message);
      res.status(500).json({
        error: `Translation failed. Google: ${primaryErrorMsg}. Fallback (MyMemory): ${fallbackErr.message}`
      });
    }
  };

  if (!GOOGLE_API_KEY) {
    console.warn('Google API Key not set, routing to fallback MyMemory API.');
    return runFallback('Google API key not configured');
  }

  try {
    const params = {
      key: GOOGLE_API_KEY,
      q: text,
      target: targetLang,
      format: 'text',
    };

    // If source is 'auto', let Google detect it
    if (sourceLang && sourceLang !== 'auto') {
      params.source = sourceLang;
    }

    const response = await axios.post(
      `https://translation.googleapis.com/language/translate/v2`,
      null,
      { params }
    );

    const result = response.data.data.translations[0];
    res.json({
      translatedText: result.translatedText,
      detectedSourceLanguage: result.detectedSourceLanguage || sourceLang,
      apiUsed: 'Google'
    });
  } catch (err) {
    const errMsg = err.response?.data?.error?.message || err.message;
    console.warn('Google Translation API failed. Routing to fallback MyMemory API. Error:', errMsg);
    return runFallback(errMsg);
  }
});

// ─── POST: Detect Language ─────────────────────────────────────────────────────
app.post('/api/detect', async (req, res) => {
  const { text } = req.body;

  if (!text) {
    return res.status(400).json({ error: 'Missing required field: text.' });
  }

  if (!GOOGLE_API_KEY) {
    return res.status(500).json({ error: 'Google API key not configured.' });
  }

  try {
    const response = await axios.post(
      `https://translation.googleapis.com/language/translate/v2/detect`,
      null,
      {
        params: {
          key: GOOGLE_API_KEY,
          q: text,
        },
      }
    );

    const detection = response.data.data.detections[0][0];
    res.json({
      language: detection.language,
      confidence: detection.confidence,
    });
  } catch (err) {
    console.error('Detection error:', err.response?.data || err.message);
    res.status(500).json({
      error: err.response?.data?.error?.message || 'Language detection failed.',
    });
  }
});

// ─── Start Server ──────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🌐 Language Translation Tool running at http://localhost:${PORT}`);
  if (!GOOGLE_API_KEY) {
    console.warn('⚠️  WARNING: GOOGLE_API_KEY is not set. Create a .env file with your API key.');
  } else {
    console.log('✅ Google API Key loaded successfully.');
  }
});
