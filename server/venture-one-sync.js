export function createVentureOneSyncHandler({ pool, url, token, fetchImpl = fetch }) {
  return async (req, res) => {
    if (!url || !token || token.length < 32) {
      return res.status(503).json({ error: 'Venture One sync is not configured on the server.' });
    }
    const userId = typeof req.userId === 'string' ? req.userId : '';
    if (!userId) return res.status(401).json({ error: 'Sign in required.' });

    try {
      const result = await pool.query(`
        select p.id::text as id, p.name, p.status, coalesce(p.progress, 0)::int as progress,
          p.github_url,
          coalesce((
            select json_agg(json_build_object(
              'id', task.id::text, 'title', task.title, 'status', task.status,
              'priority', task.priority, 'due_date', task.due_date
            ) order by task.position nulls last, task.created_at)
            from (
              select t.id, t.title, t.status, t.priority, t.due_date, t.position, t.created_at
              from project_tasks t
              where t.project_id = p.id
              order by t.position nulls last, t.created_at
              limit 500
            ) task
          ), '[]'::json) as tasks
        from projects p
        where p.owner_id = $1
          or p.id in (
            select pm.project_id from project_members pm
            where pm.user_id = $1 and pm.status = 'active'
          )
        order by p.updated_at desc nulls last
        limit 100
      `, [userId]);

      const projects = result.rows.map(row => ({
        id: String(row.id),
        name: String(row.name || 'Untitled project'),
        status: String(row.status || 'planning'),
        progress: Number.isInteger(row.progress) ? row.progress : 0,
        github_url: row.github_url || '',
        tasks: Array.isArray(row.tasks) ? row.tasks : []
      }));

      if (projects.length === 0) {
        return res.json({ ok: true, source: 'ProjectHub', accepted: 0, message: 'No accessible projects to sync.' });
      }

      const upstream = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-ProjectHub-Sync-Key': token
        },
        body: JSON.stringify({ projects }),
        signal: AbortSignal.timeout(15000)
      });

      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        return res.status(502).json({
          error: 'Venture One rejected the portfolio sync.',
          upstreamStatus: upstream.status,
          details: typeof data.error === 'string' ? data.error : undefined
        });
      }
      return res.json({ ok: true, source: 'ProjectHub', sent: projects.length, ...data });
    } catch (error) {
      console.error('ProjectHub → Venture One sync failed:', error?.message || error);
      return res.status(502).json({ error: 'Portfolio sync failed. Check Venture One availability and integration configuration.' });
    }
  };
}
