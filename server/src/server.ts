import express from "express";
import cors from "cors";
import { Server } from "socket.io";
import { Participant, Poll, Vote } from "./types";

const rooms = ["salle-a", "salle-b", "salle-c"];
const participants = new Map<string, Participant>();
const polls: Poll[] = [];
let nextPollId = 1;
const votes: Vote[] = [];

type Reply = {
  ok: boolean;
  reason?: string;
  poll?: Poll;
};

type PollInput = {
  room: string;
  question: string;
  choices: string[];
};

type VoteInput = {
  pollId: number;
  choice: string;
};

function findOpenPoll(room: string): Poll | undefined {
  return polls.find((poll) => poll.room === room && poll.open);
}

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

    const openPoll = findOpenPoll(room);
    if (openPoll) {
      socket.emit("poll:current", { poll: openPoll, results: getResults(openPoll) });
    }
  });

  socket.on("vote", ({ pollId, choice }: VoteInput, ack: (reply: Reply) => void) => {
    const poll = polls.find((p) => p.id === pollId);
    if (!poll) {
      return ack({ ok: false, reason: "Sondage introuvable" });
    }
    if (!poll.open) {
      return ack({ ok: false, reason: "Le sondage est clos" });
    }
    if (!poll.choices.includes(choice)) {
      return ack({ ok: false, reason: "Choix inconnu" });
    }
    if (participant.room !== poll.room) {
      return ack({ ok: false, reason: "Tu n'es pas dans la salle de ce sondage" });
    }
    const alreadyVoted = votes.some((vote) => vote.pollId === poll.id && vote.pseudo === participant.pseudo);
    if (alreadyVoted) {
      return ack({ ok: false, reason: "Tu as déjà voté" });
    }

    votes.push({ pollId: poll.id, pseudo: participant.pseudo, choice });
    ack({ ok: true, poll });

    const results = getResults(poll);
    io.to(poll.room).emit("poll:results", { poll, results });
    admin.emit("poll:results", { poll, results });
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

  socket.emit("room:list", rooms);

  socket.on("poll:open", ({ room, question, choices }: PollInput, ack: (reply: Reply) => void) => {
    if (!rooms.includes(room)) {
      return ack({ ok: false, reason: "Salle inconnue" });
    }
    if (typeof question !== "string" || question.trim() === "") {
      return ack({ ok: false, reason: "La question est vide" });
    }
    if (!Array.isArray(choices)) {
      return ack({ ok: false, reason: "Choix invalides" });
    }
    const cleanChoices = choices.map((choice) => String(choice).trim()).filter((choice) => choice !== "");
    if (cleanChoices.length < 2 || cleanChoices.length > 4) {
      return ack({ ok: false, reason: "Il faut entre 2 et 4 choix" });
    }
    if (new Set(cleanChoices).size !== cleanChoices.length) {
      return ack({ ok: false, reason: "Deux choix sont identiques" });
    }
    if (findOpenPoll(room)) {
      return ack({ ok: false, reason: "Un sondage est déjà ouvert dans cette salle" });
    }

    const poll: Poll = {
      id: nextPollId++,
      room,
      question: question.trim(),
      choices: cleanChoices,
      open: true,
    };
    polls.push(poll);
    ack({ ok: true, poll });

    const results = getResults(poll);
    io.to(room).emit("poll:current", { poll, results });
    admin.emit("poll:current", { poll, results });
  });

  socket.on("poll:close", (room: string, ack: (reply: Reply) => void) => {
    const poll = findOpenPoll(room);
    if (!poll) {
      return ack({ ok: false, reason: "Aucun sondage ouvert dans cette salle" });
    }
    poll.open = false;
    const results = getResults(poll);
    io.to(room).emit("poll:closed", { poll, results });
    admin.emit("poll:closed", { poll, results });
    ack({ ok: true, poll });
  });
});
