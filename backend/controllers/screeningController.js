const { parseResume } = require("../utils/resumeParser");
const fs = require('fs');
dotenv.config();

const analyzeResume = async (req, res) => {
  try {
    if (!req.file || !req.body.jobDescription) {
      return res.status(400).json({ message: "Resume and Job Description are required." });
    }

    const resumePath = req.file.path;
    const jobDescription = req.body.jobDescription;

    // 1. Parse Resume Text
    const resumeText = await parseResume(resumePath);

    // 2. Prepare Prompt
    const prompt = `
      Act as an expert Technical Recruiter and Career Coach. 
      Compare the following Candidate Resume against the Job Description (JD).
      
      Job Description:
      "${jobDescription}"

      Candidate Resume:
      "${resumeText}"

      Output a strictly formatted JSON object with the following structure (no markdown code blocks, just raw JSON):
      {
        "matchScore": <number 0-100>,
        "matchStatus": <"Strong Match" | "Good Match" | "Weak Match">,
        "summary": "<2 sentence summary of fit>",
        "missingSkills": {
          "critical": ["<skill1>", "<skill2>"],
          "optional": ["<skill1>"]
        },
        "resumeImprovements": [
          "<specific actionable tip to improve the resume for this role>"
        ],
        "learningPlan": [
          {
            "week": 1,
            "focus": "<topic>",
            "action": "<what to learn/build>"
          },
             {
            "week": 2,
            "focus": "<topic>",
            "action": "<what to learn/build>"
          },
             {
            "week": 3,
            "focus": "<topic>",
            "action": "<what to learn/build>"
          },
             {
            "week": 4,
            "focus": "<topic>",
            "action": "<what to learn/build>"
          }
        ]
      }
    `;

    // 3. Call Gemini API via fetch
    const API_KEY = process.env.GEMINI_API_KEY;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${API_KEY}`;

    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            contents: [{
                parts: [{ text: prompt }]
            }]
        })
    });

    const data = await response.json();

    // Handle API Errors
    if (!response.ok) {
        console.error("Gemini API Error:", data);
        const errorMessage = data.error?.message || "Unknown API Error";
        throw new Error(`Gemini API Failed: ${errorMessage}`);
    }

    // Extract Text
    let aiText = "";
    if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
        aiText = data.candidates[0].content.parts[0].text;
    } else {
        throw new Error("Invalid response structure from Gemini API");
    }

    // Clean up JSON string
    const cleanedText = aiText.replace(/```json/g, '').replace(/```/g, '').trim();
    
    let analysisData;
    try {
        analysisData = JSON.parse(cleanedText);
    } catch (parseError) {
        console.error("JSON Parse Error:", parseError);
        console.log("Raw Text:", aiText);
        return res.status(500).json({ message: "AI response was not valid JSON." });
    }

    // Clean up file
    fs.unlinkSync(resumePath);

    res.json({ success: true, analysis: analysisData });

  } catch (error) {
    console.error("Screening Error:", error);
    res.status(500).json({ message: error.message || "Failed to analyze resume." });
  }
};

module.exports = { analyzeResume };
