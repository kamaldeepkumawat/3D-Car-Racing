async function call(path, body) {
  const res = await fetch(`/api${path}`, body && {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Request failed');
  return data;
}

export const startRace = () => call('/races', {});
export const submitScore = score => call('/scores', score);
export const getLeaderboard = () => call('/leaderboard');
export const getGhost = () => call('/ghost');
