// مولّد من patch-item3b-pick-team-e7a3c67f.py
const ANCHOR = "    if (type === 'LEAVE_ROOM' && isHost()) {";
const BLOCK = "    if (type === 'PICK_TEAM' && isHost() && r.state.status === 'lobby') {\n      const wantTeam = (Number(ev.team) | 0) === 1 ? 1 : 0;\n      r.state.players = (r.state.players || []).map((p) => p.peerId === ev.peerId ? { ...p, team: wantTeam } : p);\n      publishRoomState();\n      if (S.view === 'online-lobby') renderLobby();\n      return;\n    }\n";
const MARK = "type === 'PICK_TEAM' && isHost()";
module.exports = { ANCHOR, BLOCK, MARK };
