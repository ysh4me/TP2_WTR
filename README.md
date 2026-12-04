# TP 2 : sondages en direct

Outil de sondages en direct pour un salon de conférences, avec socket.io.

Dépôt Git : https://github.com/ysh4me/TP2_WTR

## Lancement

Seul Docker est nécessaire.

```bash
docker compose up --build -d
```

- Participants : http://localhost:3000
- Animateur : http://localhost:3000/admin.html
- Serveur socket.io : http://localhost:3001

Pour arrêter :

```bash
docker compose down
```

## Token de test de l'animateur

```
secret-animateur
```

Le token est lu dans la variable d'environnement `ADMIN_TOKEN` (voir `.env.example`). Sans fichier `.env`, `docker compose` utilise `secret-animateur` par défaut.

## Structure

```
server/   serveur Node.js, Express 5, TypeScript, socket.io (port 3001)
client/   client séparé, Express qui sert les pages HTML (port 3000)
  public/index.html   page des participants
  public/admin.html   page de l'animateur
```

Les données restent en mémoire. Les salles sont `salle-a`, `salle-b` et `salle-c`.

## Événements socket.io

Types utilisés :

- `Poll` : `{ id, room, question, choices, open }`
- `Results` : `Record<string, number>`, nombre de votes par choix
- `Reply` : `{ ok: boolean, reason?: string, poll?: Poll }`, réponse du serveur par accusé de réception (ack)

### Namespace `/` (participants)

| Événement | Sens | Données |
|---|---|---|
| `auth.pseudo` (handshake) | client → serveur | `{ pseudo: string }` à la connexion |
| `connect_error` | serveur → client | `Error` avec la raison du refus : `Pseudo obligatoire` ou `Pseudo déjà pris` |
| `room:list` | serveur → client | `string[]`, la liste des salles, envoyée à la connexion |
| `room:join` | client → serveur | `room: string`, rejoindre une salle (quitte l'ancienne) |
| `room:members` | serveur → salle | `string[]`, pseudos des présents, à chaque arrivée, départ ou déconnexion |
| `poll:current` | serveur → salle ou arrivant | `{ poll: Poll, results: Results }`, à l'ouverture ou à l'arrivée dans une salle avec un sondage ouvert |
| `vote` | client → serveur | `{ pollId: number, choice: string }`, ack `Reply` : vote accepté ou refus avec la raison |
| `poll:results` | serveur → salle | `{ poll: Poll, results: Results }`, après chaque vote accepté |
| `poll:closed` | serveur → salle | `{ poll: Poll, results: Results }`, résultats finaux à la clôture |

Raisons de refus d'un vote : `Sondage introuvable`, `Le sondage est clos`, `Choix inconnu`, `Tu n'es pas dans la salle de ce sondage`, `Tu as déjà voté`.

### Namespace `/admin` (animateur)

| Événement | Sens | Données |
|---|---|---|
| `auth.token` (handshake) | client → serveur | `{ token: string }` à la connexion |
| `connect_error` | serveur → client | `Error` avec la raison du refus : `Token animateur invalide` |
| `room:list` | serveur → client | `string[]`, la liste des salles, envoyée à la connexion |
| `poll:open` | client → serveur | `{ room: string, question: string, choices: string[] }`, ack `Reply` : sondage ouvert ou refus avec la raison |
| `poll:close` | client → serveur | `room: string`, ack `Reply` : sondage clos ou refus avec la raison |
| `poll:current` | serveur → animateur | `{ poll: Poll, results: Results }`, à l'ouverture d'un sondage |
| `poll:results` | serveur → animateur | `{ poll: Poll, results: Results }`, après chaque vote accepté |
| `poll:closed` | serveur → animateur | `{ poll: Poll, results: Results }`, résultats finaux à la clôture |

Raisons de refus d'ouverture : `Salle inconnue`, `La question est vide`, `Choix invalides`, `Il faut entre 2 et 4 choix`, `Deux choix sont identiques`, `Un sondage est déjà ouvert dans cette salle`.

Raison de refus de clôture : `Aucun sondage ouvert dans cette salle`.

## Exigences

| Exigence | État |
|---|---|
| F1 Pseudo contrôlé à la connexion | Terminé |
| F2 Au moins 3 salles, une seule salle à la fois | Terminé |
| F3 Liste des présents à jour | Terminé |
| F4 Espace animateur protégé par token | Terminé |
| F5 Ouverture d'un sondage avec confirmation ou refus | Terminé |
| F6 Clôture d'un sondage et résultats finaux | Terminé |
| F7 Sondage reçu par la salle et par les arrivants | Terminé |
| F8 Vote validé par le serveur avec réponse directe | Terminé |
| F9 Résultats en direct pour la salle et l'animateur uniquement | Terminé |
| F10 Un seul vote par pseudo et par sondage | Terminé |

## Bonus

| Bonus | État |
|---|---|
| B1 Retour automatique dans la salle après coupure réseau | Non fait |
| B2 Durée de sondage et clôture automatique | Non fait |
| B3 Présents et votants par salle pour l'animateur | Non fait |
| B4 Message privé de l'animateur à un participant | Non fait |
