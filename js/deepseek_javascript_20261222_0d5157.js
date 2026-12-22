const match = rawMatches.find(x => x.dbKey === key);
const winPrize = match?.total_prize || 0;
document.getElementById('join-page-win').innerText = winPrize;