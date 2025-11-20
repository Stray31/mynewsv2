import express from "express";
import axios from "axios";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();
const app = express();

app.use(cors());
app.use(express.json());

app.get("/api/news", async (req, res) => {
  try {
    const { page = 1, category = "", q = "" } = req.query;

    const response = await axios.get("https://newsapi.org/v2/top-headlines", {
      params: {
        country: "us",
        pageSize: 10,
        page, // 👈 this allows pagination
        category: category || undefined,
        q: q || undefined,
        apiKey: process.env.NEWS_API_KEY,
      },
    });

    res.json({ articles: response.data.articles });
  } catch (err) {
    console.error("Error fetching news:", err.message);
    res.status(500).json({ message: "Failed to fetch news." });
  }
});



const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`✅ News service running on port ${PORT}`));
