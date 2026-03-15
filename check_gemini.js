const https = require('https');
require('dotenv').config();

const apiKey = process.env.GEMINI_API_KEY;
const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;

https.get(url, (res) => {
    let data = '';
    res.on('data', (chunk) => data += chunk);
    res.on('end', () => {
        try {
            const json = JSON.parse(data);
            if (json.models) {
                console.log("Common models found:");
                json.models.forEach(m => {
                    if (m.name.includes('gemini')) {
                        console.log(` - ${m.name}`);
                    }
                });
            } else {
                console.log("No models array found:", json);
            }
        } catch (e) {
            console.error("Parse error:", e.message);
            console.log("Raw data:", data);
        }
    });
}).on('error', (err) => {
    console.error("Fetch error:", err.message);
});
