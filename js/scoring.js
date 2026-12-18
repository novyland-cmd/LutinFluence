export function ranking(players, success, points) {
  return players.map(p => {
    let deduction = 0, discretion = 0
    if (success) for (const q of players) if (q !== p) {
      if (p.answer[q.id] === q.role.objectif.id) deduction += points.bonneDeduction
      if (q.answer[p.id] !== p.role.objectif.id) discretion += points.discretion
    }
    return { name: p.name, role: p.role, score: p.score, deduction, discretion, total: p.score + deduction + discretion }
  }).sort((a, b) => b.total - a.total)
}
