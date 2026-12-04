import express from "express";
import cors from "cors";
import { Server } from "socket.io";
import { Participant, Poll, Vote } from "./types";

const rooms = ["salle-a", "salle-b", "salle-c"];
const participants = new Map<string, Participant>();
const polls: Poll[] = [];
let nextPollId = 1;
const votes: Vote[] = [];

function getResults(poll: Poll): Record<string, number> {
  const results: Record<string, number> = {};
  for (const choice of poll.choices) {
    results[choice] = 0;
  }
  for (const vote of votes) {
    if (vote.pollId === poll.id) {
      results[vote.choice]++;
    }
  }
  return results;
}

const app = express();
app.use(cors());
app.use(express.json());

const PORT = Number(process.env.PORT) || 3001;
const server = app.listen(PORT, () =>
  console.log(`http://localhost:${PORT}`)
);

const io = new Server(server, {
  cors: { origin: "*" },
});

io.on("connection", (socket) => {
  console.log("Connecté :", socket.id);
  socket.on("disconnect", () => {
    console.log("Parti :", socket.id);
  });
});
