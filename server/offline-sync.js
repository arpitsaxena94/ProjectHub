export function offlineSync(pool, clean) {
  return async (req, res) => {
    const mutations = Array.isArray(req.body?.mutations) ? req.body.mutations.slice(0, 100) : [];
    const results = [];
    for (const m of mutations) {
      const mutationId = String(m?.mutationId || '');
      const method = String(m?.method || '').toUpperCase();
      const route = String(m?.path || '');
      const b = m?.body && typeof m.body === 'object' ? m.body : {};
      if (!/^[0-9a-f-]{36}$/i.test(mutationId)) {
        results.push({ mutationId, ok: false, error: 'Invalid mutation id' }); continue;
      }
      const projectId = route.match(/^\/projects\/([0-9a-f-]{36})$/i)?.[1];
      const taskId = route.match(/^\/tasks\/([0-9a-f-]{36})$/i)?.[1];
      const milestoneId = route.match(/^\/milestones\/([0-9a-f-]{36})$/i)?.[1];
      const allowed = (route === '/projects' && method === 'POST') ||
        (projectId && ['PUT','DELETE'].includes(method)) ||
        (route === '/tasks' && method === 'POST') ||
        (taskId && ['PUT','PATCH','DELETE'].includes(method)) ||
        (route === '/milestones' && method === 'POST') ||
        (milestoneId && ['PUT','DELETE'].includes(method));
      if (!allowed) { results.push({ mutationId, ok: false, error: 'Unsupported offline operation' }); continue; }

      const db = await pool.connect();
      try {
        await db.query('begin');
        const claim = await db.query(
          'insert into offline_mutations(user_id,mutation_id,result) values($1,$2,$3::jsonb) on conflict do nothing returning mutation_id',
          [req.userId, mutationId, JSON.stringify({ pending: true })]
        );
        if (!claim.rowCount) {
          const prior = await db.query('select result from offline_mutations where user_id=$1 and mutation_id=$2', [req.userId, mutationId]);
          await db.query('commit');
          results.push({ mutationId, ok: true, ...(prior.rows[0]?.result || {}) });
          continue;
        }

        let result = {};
        if (route === '/projects' && method === 'POST') {
          if (!/^[0-9a-f-]{36}$/i.test(String(b.id || '')) || !clean(b.name)) throw new Error('Project id and name are required');
          const status = clean(b.status) || 'active', priority = clean(b.priority) || 'medium';
          if (!['planning','active','on_hold','completed','archived'].includes(status) || !['low','medium','high','critical'].includes(priority)) throw new Error('Invalid project status or priority');
          const q = await db.query(
            `insert into projects(id,owner_id,name,description,category,status,health,priority,progress,start_date,due_date)
             values($1,$2,$3,$4,$5,$6,'on_track',$7,$8,$9,$10) returning *`,
            [b.id, req.userId, clean(b.name), clean(b.description)||'', clean(b.category)||'General', status, priority, Math.min(100,Math.max(0,Number(b.progress)||0)), b.start_date||null, b.due_date||null]
          );
          await db.query(`insert into project_activity(project_id,actor_id,action,entity_type,entity_id,details) values($1::uuid,$2,'Created project','project',$1::text,$3::jsonb)`, [q.rows[0].id, req.userId, JSON.stringify({name:q.rows[0].name})]);
          result = { item: q.rows[0] };
        } else if (projectId) {
          if (method === 'DELETE') {
            const q = await db.query('delete from projects where id=$1 and owner_id=$2 returning id', [projectId,req.userId]);
            if (!q.rowCount) throw new Error('Project not found or permission denied');
            result = { deleted: true };
          } else {
            if (!clean(b.name)) throw new Error('Project name is required');
            const status=clean(b.status)||'active', priority=clean(b.priority)||'medium';
            if (!['planning','active','on_hold','completed','archived'].includes(status)||!['low','medium','high','critical'].includes(priority)) throw new Error('Invalid project status or priority');
            const q=await db.query(`update projects set name=$1,description=$2,category=$3,status=$4,priority=$5,progress=$6,start_date=$7,due_date=$8,updated_at=now() where id=$9 and owner_id=$10 returning *`,
              [clean(b.name),clean(b.description)||'',clean(b.category)||'General',status,priority,Math.min(100,Math.max(0,Number(b.progress)||0)),b.start_date||null,b.due_date||null,projectId,req.userId]);
            if (!q.rowCount) throw new Error('Project not found or permission denied');
            await db.query(`insert into project_activity(project_id,actor_id,action,entity_type,entity_id,details) values($1::uuid,$2,'Updated project','project',$1::text,$3::jsonb)`,[projectId,req.userId,JSON.stringify({name:q.rows[0].name})]);
            result={item:q.rows[0]};
          }
        } else if (route === '/tasks' && method === 'POST') {
          if (!/^[0-9a-f-]{36}$/i.test(String(b.id||'')) || !b.project_id || !clean(b.title)) throw new Error('Task id, project and title are required');
          const role=await db.query(`select case when p.owner_id=$2 then 'owner' else pm.role end role from projects p left join project_members pm on pm.project_id=p.id and pm.user_id=$2 and pm.status='active' where p.id=$1 and (p.owner_id=$2 or pm.user_id=$2) limit 1`,[b.project_id,req.userId]);
          if (!role.rowCount || !['owner','admin','member'].includes(role.rows[0].role)) throw new Error('Project not found or task creation is not permitted');
          const priority=clean(b.priority)||'medium'; if(!['low','medium','high','critical'].includes(priority)) throw new Error('Invalid task priority');
          const q=await db.query(`insert into project_tasks(id,project_id,title,description,priority,status,start_date,due_date) values($1,$2,$3,$4,$5,'todo',$6,$7) returning *`,[b.id,b.project_id,clean(b.title),clean(b.description)||'',priority,b.start_date||null,b.due_date||null]);
          await db.query(`insert into project_activity(project_id,actor_id,action,entity_type,entity_id,details) values($1,$2,'Added task','task',$3,$4::jsonb)`,[b.project_id,req.userId,q.rows[0].id,JSON.stringify({title:q.rows[0].title})]);
          result={item:q.rows[0]};
        } else if (taskId) {
          if (method==='DELETE') {
            const q=await db.query(`delete from project_tasks t using projects p where t.project_id=p.id and t.id=$1 and (p.owner_id=$2 or exists(select 1 from project_members pm where pm.project_id=p.id and pm.user_id=$2 and pm.status='active' and pm.role='admin')) returning t.id,t.project_id,t.title`,[taskId,req.userId]);
            if(!q.rowCount) throw new Error('Task not found or deletion is not permitted');
            await db.query(`insert into project_activity(project_id,actor_id,action,entity_type,entity_id,details) values($1,$2,'Deleted task','task',$3,$4::jsonb)`,[q.rows[0].project_id,req.userId,q.rows[0].id,JSON.stringify({title:q.rows[0].title})]);
            result={deleted:true};
          } else if(method==='PATCH') {
            const status=clean(b.status); if(!['todo','in_progress','review','done','cancelled'].includes(status)) throw new Error('Invalid task status');
            const q=await db.query(`update project_tasks t set status=$1,updated_at=now() from projects p where t.project_id=p.id and t.id=$2 and (p.owner_id=$3 or exists(select 1 from project_members pm where pm.project_id=p.id and pm.user_id=$3 and pm.status='active' and pm.role in ('admin','member'))) returning t.*`,[status,taskId,req.userId]);
            if(!q.rowCount) throw new Error('Task not found or update is not permitted');
            result={item:q.rows[0]};
          } else {
            const priority=clean(b.priority)||'medium',status=clean(b.status)||'todo';
            if(!clean(b.title)||!['low','medium','high','critical'].includes(priority)||!['todo','in_progress','review','done','cancelled'].includes(status)) throw new Error('Invalid task fields');
            const q=await db.query(`update project_tasks t set title=$1,description=$2,priority=$3,status=$4,start_date=$5,due_date=$6,updated_at=now() from projects p where t.project_id=p.id and t.id=$7 and (p.owner_id=$8 or exists(select 1 from project_members pm where pm.project_id=p.id and pm.user_id=$8 and pm.status='active' and pm.role in ('admin','member'))) returning t.*`,[clean(b.title),clean(b.description)||'',priority,status,b.start_date||null,b.due_date||null,taskId,req.userId]);
            if(!q.rowCount) throw new Error('Task not found or update is not permitted');
            await db.query(`insert into project_activity(project_id,actor_id,action,entity_type,entity_id,details) values($1,$2,'Updated task','task',$3,$4::jsonb)`,[q.rows[0].project_id,req.userId,q.rows[0].id,JSON.stringify({title:q.rows[0].title,status:q.rows[0].status})]);
            result={item:q.rows[0]};
          }
        } else if (route==='/milestones' && method==='POST') {
          if(!/^[0-9a-f-]{36}$/i.test(String(b.id||''))||!b.project_id||!clean(b.title)) throw new Error('Milestone id, project and title are required');
          const role=await db.query(`select case when p.owner_id=$2 then 'owner' else pm.role end role from projects p left join project_members pm on pm.project_id=p.id and pm.user_id=$2 and pm.status='active' where p.id=$1 and (p.owner_id=$2 or pm.user_id=$2) limit 1`,[b.project_id,req.userId]);
          if(!role.rowCount||!['owner','admin','member'].includes(role.rows[0].role)) throw new Error('Project not found or milestone creation is not permitted');
          const q=await db.query(`insert into project_milestones(id,project_id,title,description,due_date,status) values($1,$2,$3,$4,$5,'upcoming') returning *`,[b.id,b.project_id,clean(b.title),clean(b.description)||'',b.due_date||null]);
          result={item:q.rows[0]};
        } else if (milestoneId) {
          if(method==='DELETE') {
            const q=await db.query(`delete from project_milestones m using projects p where m.project_id=p.id and m.id=$1 and (p.owner_id=$2 or exists(select 1 from project_members pm where pm.project_id=p.id and pm.user_id=$2 and pm.status='active' and pm.role='admin')) returning m.id`,[milestoneId,req.userId]);
            if(!q.rowCount) throw new Error('Milestone not found or deletion is not permitted');
            result={deleted:true};
          } else {
            const status=clean(b.status)||'upcoming'; if(!clean(b.title)||!['upcoming','in_progress','completed','missed'].includes(status)) throw new Error('Invalid milestone fields');
            const q=await db.query(`update project_milestones m set title=$1,description=$2,due_date=$3,status=$4 from projects p where m.project_id=p.id and m.id=$5 and (p.owner_id=$6 or exists(select 1 from project_members pm where pm.project_id=p.id and pm.user_id=$6 and pm.status='active' and pm.role in ('admin','member'))) returning m.*`,[clean(b.title),clean(b.description)||'',b.due_date||null,status,milestoneId,req.userId]);
            if(!q.rowCount) throw new Error('Milestone not found or update is not permitted');
            await db.query(`insert into project_activity(project_id,actor_id,action,entity_type,entity_id,details) values($1,$2,'Updated milestone','milestone',$3,$4::jsonb)`,[q.rows[0].project_id,req.userId,q.rows[0].id,JSON.stringify({title:q.rows[0].title,status:q.rows[0].status})]);
            result={item:q.rows[0]};
          }
        }
        await db.query('update offline_mutations set result=$3::jsonb,applied_at=now() where user_id=$1 and mutation_id=$2',[req.userId,mutationId,JSON.stringify(result)]);
        await db.query('commit');
        results.push({mutationId,ok:true,...result});
      } catch (error) {
        await db.query('rollback');
        results.push({mutationId,ok:false,error:error.message||'Offline change failed'});
      } finally {
        db.release();
      }
    }
    const failed=results.filter(x=>!x.ok).length;
    res.json({ok:failed===0,results,applied:results.length-failed,failed});
  };
}
