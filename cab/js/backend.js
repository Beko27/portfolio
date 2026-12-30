// Portfolio demo: reports live in memory and are gone on reload.
export async function connect() {
  const row = (id, part, problem) => ({ id, part, problem, at: new Date(Date.now() - id * 36e5).toISOString(), metoo: 0 });
  const open = [row(1, '1P button 3', 'Not registering'), row(2, '2P sensor A1', 'Misses hits')];
  const rpc = async (fn, a) => {
    if (fn === 'cab_reports_list') return { data: { open: [...open], fixed: [] } };
    if (fn === 'send_report') { for (const part of a.p_part.split(',')) open.unshift({ ...row(open.length + 1, part, a.p_problem), at: new Date().toISOString() }); return { data: 'ok' }; }
    if (fn === 'me_too') return { data: 'ok' };
    return { data: { error: 'bad_pin' } };
  };
  return { backend: { rpc }, demo: true };
}
