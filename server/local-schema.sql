-- ProjectHub embedded local PostgreSQL schema. Kept aligned with the hosted public schema.
create table if not exists projects (
 id uuid primary key default gen_random_uuid(),
 owner_id text not null,
 name varchar(160) not null,
 description text not null default '',
 category varchar(40) not null default 'General',
 status varchar(24) not null default 'planning',
 health varchar(24) not null default 'on_track',
 priority varchar(16) not null default 'medium',
 progress smallint not null default 0,
 start_date date,
 due_date date,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 github_repo_full_name text,
 github_url text,
 github_default_branch text,
 github_visibility text,
 github_archived boolean not null default false
);
create table if not exists project_tasks (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references projects(id) on delete cascade,
 title varchar(240) not null,
 description text not null default '',
 status varchar(24) not null default 'todo',
 priority varchar(16) not null default 'medium',
 assignee_id text,
 start_date date,
 due_date date,
 position integer not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists project_milestones (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references projects(id) on delete cascade,
 title varchar(200) not null,
 description text not null default '',
 due_date date,
 status varchar(20) not null default 'upcoming',
 created_at timestamptz not null default now()
);
create table if not exists project_activity (
 id bigserial primary key,
 project_id uuid not null references projects(id) on delete cascade,
 actor_id text not null,
 action varchar(80) not null,
 entity_type varchar(40) not null,
 entity_id text,
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create table if not exists project_tags (
 id uuid primary key default gen_random_uuid(),
 owner_id text not null,
 name varchar(48) not null,
 color varchar(24) not null default 'indigo',
 created_at timestamptz not null default now(),
 unique(owner_id,name)
);
create table if not exists project_tag_links (
 project_id uuid not null references projects(id) on delete cascade,
 tag_id uuid not null references project_tags(id) on delete cascade,
 primary key(project_id,tag_id)
);
create index if not exists projects_owner_updated_idx on projects(owner_id,updated_at desc);
create index if not exists project_tasks_project_idx on project_tasks(project_id);
create index if not exists project_milestones_project_idx on project_milestones(project_id);
create index if not exists project_activity_project_idx on project_activity(project_id,created_at desc);
create table if not exists local_users (
 id uuid primary key default gen_random_uuid(),
 email varchar(320) not null unique,
 name varchar(160) not null,
 password_hash text not null,
 password_salt text not null,
 created_at timestamptz not null default now()
);

create table if not exists task_dependencies (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references projects(id) on delete cascade,
 predecessor_task_id uuid not null references project_tasks(id) on delete cascade,
 successor_task_id uuid not null references project_tasks(id) on delete cascade,
 created_by text not null,
 created_at timestamptz not null default now(),
 constraint task_dependencies_no_self check (predecessor_task_id <> successor_task_id),
 unique(predecessor_task_id,successor_task_id)
);
create index if not exists task_dependencies_project_idx on task_dependencies(project_id);


create table if not exists market_research (
 id uuid primary key default gen_random_uuid(),
 owner_id text not null,
 project_id uuid references projects(id) on delete set null,
 title varchar(180) not null,
 industry varchar(120) not null default '',
 research_type varchar(24) not null default 'market' check (research_type in ('market','competitor','customer','trend','opportunity','other')),
 competitor varchar(180) not null default '',
 target_audience varchar(180) not null default '',
 source_url text not null default '',
 findings text not null default '',
 opportunities text not null default '',
 status varchar(20) not null default 'in_progress' check (status in ('planned','in_progress','completed','archived')),
 research_date date,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists market_research_owner_date_idx on market_research(owner_id,research_date desc,created_at desc);
create index if not exists market_research_project_idx on market_research(project_id,research_date desc);
