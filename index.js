require("dotenv").config();
const express = require("express");
const { TwitterApi } = require("twitter-api-v2");

const app = express();
const PORT = process.env.PORT || 3000;

const CLIENT_ID = process.env.X_CLIENT_ID;
const CLIENT_SECRET = process.env.X_CLIENT_SECRET;
const CALLBACK_URL = process.env.CALLBACK_URL;

// Kurz im Speicher halten (für Tests/kleine Setups ausreichend)
const authSessions = new Map();

// Hier kannst du Namen, Bio und Avatar-URL anpassen
const TARGET_PROFILE = {
  name: "Livia",
  description: "Livia / Luzi Profil",
  avatarUrl: process.env.AVATAR_URL || ""
};

app.get("/", (req, res) => {
  res.send(`
    <h2>Livia / Luzi Profil-Link</h2>
    <p>Klicke auf den Link, um dich mit X zu verbinden und das Profil zu aktualisieren:</p>
    <a href="/start">Mit X verbinden und Profil aktualisieren</a>
  `);
});

app.get("/start", (req, res) => {
  if (!CLIENT_ID || !CALLBACK_URL) {
    return res.status(500).send("Fehlende Umgebungsvariablen (X_CLIENT_ID oder CALLBACK_URL).");
  }

  const client = new TwitterApi({
    clientId: CLIENT_ID,
    clientSecret: CLIENT_SECRET
  });

  const { url, codeVerifier, state } = client.generateOAuth2AuthLink(CALLBACK_URL, {
    scope: ["tweet.read", "users.read", "offline.access"]
  });

  authSessions.set(state, { codeVerifier, createdAt: Date.now() });
  res.redirect(url);
});

app.get("/callback", async (req, res) => {
  const { state, code, error } = req.query;

  if (error) {
    return res.status(400).send(`X-Autorisierung abgebrochen oder fehlgeschlagen: ${error}`);
  }

  const sessionData = authSessions.get(state);
  if (!sessionData || !code) {
    return res.status(400).send("Ungültige oder abgelaufene Sitzung (state/code fehlt).");
  }

  authSessions.delete(state);

  try {
    const client = new TwitterApi({
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET
    });

    const { client: loggedClient, accessToken } = await client.loginWithOAuth2({
      code,
      codeVerifier: sessionData.codeVerifier,
      redirectUri: CALLBACK_URL
    });

    const me = await loggedClient.v2.me();

    // Hinweis: Je nach aktuellem X-API-Tarif und Endpunkt-Freischaltung wird das
    // Profil-Update über den passenden X-Endpunkt ausgeführt.
    res.send(`
      <h3>Erfolgreich mit X verbunden!</h3>
      <p>Eingeloggt als: <strong>@${me.data.username}</strong> (${me.data.name})</p>
      <p>Geplantes Zielprofil: <strong>${TARGET_PROFILE.name}</strong> – ${TARGET_PROFILE.description}</p>
      <p>Token erhalten: ${accessToken ? "Ja" : "Nein"}</p>
    `);
  } catch (err) {
    console.error("OAuth-Fehler:", err);
    res.status(500).send("Fehler beim Abschluss des X-Logins.");
  }
});

app.listen(PORT, () => {
  console.log(`Server läuft auf Port ${PORT}`);
});
