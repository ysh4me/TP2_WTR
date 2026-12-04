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

io.use((socket, next) => {
  const pseudo = socket.handshake.auth.pseudo;
  if (typeof pseudo !== "string" || pseudo.trim() === "") {
    return next(new Error("Pseudo obligatoire"));
  }
  for (const participant of participants.values()) {
    if (participant.pseudo === pseudo.trim()) {
      return next(new Error("Pseudo déjà pris"));
    }
  }
  next();
});

function sendMembers(room: string) {
  const members: string[] = [];
  for (const participant of participants.values()) {
    if (participant.room === room) {
      members.push(participant.pseudo);
    }
  }
  io.to(room).emit("room:members", members);
}

io.on("connection", (socket) => {
  const pseudo = String(socket.handshake.auth.pseudo).trim();
  const participant: Participant = { pseudo, room: null };
  participants.set(socket.id, participant);
  console.log("Connecté :", pseudo);

  socket.emit("room:list", rooms);

  socket.on("room:join", (room: string) => {
    if (!rooms.includes(room) || participant.room === room) {
      return;
    }
    const oldRoom = participant.room;
    if (oldRoom) {
      socket.leave(oldRoom);
    }
    participant.room = room;
    socket.join(room);
    if (oldRoom) {
      sendMembers(oldRoom);
    }
    sendMembers(room);
  });

  socket.on("disconnect", () => {
    participants.delete(socket.id);
    if (participant.room) {
      sendMembers(participant.room);
    }
    console.log("Parti :", pseudo);
  });
});

const admin = io.of("/admin");

admin.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!token || token !== process.env.ADMIN_TOKEN) {
    return next(new Error("Token animateur invalide"));
  }
  next();
});

admin.on("connection", (socket) => {
  console.log("Animateur connecté :", socket.id);
});
