-- #genai - Supabase schema for NEET paper digitization and delivery.

create extension if not exists "pgcrypto";

create table if not exists subjects (
  id smallint primary key,
  name text unique not null
);

create table if not exists chapters (
  id serial primary key,
  subject_id smallint not null references subjects(id),
  name text not null,
  ncert_class smallint,
  unique (subject_id, name)
);

create table if not exists papers (
  id uuid primary key default gen_random_uuid(),
  year int not null,
  exam_name text not null,
  paper_code text not null,
  total_questions int not null,
  duration_minutes int not null,
  marks_correct int not null default 4,
  marks_incorrect int not null default 1,
  unique (year, paper_code)
);

create table if not exists questions (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references papers(id) on delete cascade,
  question_number int not null,
  subject_id smallint not null references subjects(id),
  chapter_id int references chapters(id),
  question_text text not null,
  question_image_url text,
  options jsonb not null,
  correct_option char(1) not null check (correct_option in ('A', 'B', 'C', 'D')),
  extraction_confidence numeric not null default 0.5,
  needs_review boolean not null default false,
  explanation text,
  subtopic text,
  difficulty text check (difficulty in ('easy', 'medium', 'hard')),
  has_visual boolean not null default false,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  unique (paper_id, question_number)
);

alter table questions add column if not exists extraction_confidence numeric not null default 0.5;
alter table questions add column if not exists needs_review boolean not null default false;
alter table questions add column if not exists subtopic text;
alter table questions add column if not exists difficulty text check (difficulty in ('easy', 'medium', 'hard'));
alter table questions add column if not exists has_visual boolean not null default false;
alter table questions add column if not exists options_image_url text;
alter table questions add column if not exists correct_options jsonb;
alter table questions add column if not exists options_display_mode text not null default 'text' check (options_display_mode in ('text', 'numbered'));

insert into subjects (id, name)
values
  (1, 'Physics'),
  (2, 'Chemistry'),
  (3, 'Botany'),
  (4, 'Zoology')
on conflict (id) do update set name = excluded.name;

-- #genai - Canonical NEET syllabus chapters (NCERT aligned).
insert into chapters (subject_id, name, ncert_class)
values
  -- Physics (Class 11)
  (1, 'Physical World', 11),
  (1, 'Units and Measurements', 11),
  (1, 'Motion in a Straight Line', 11),
  (1, 'Motion in a Plane', 11),
  (1, 'Laws of Motion', 11),
  (1, 'Work, Energy and Power', 11),
  (1, 'System of Particles and Rotational Motion', 11),
  (1, 'Gravitation', 11),
  (1, 'Mechanical Properties of Solids', 11),
  (1, 'Mechanical Properties of Fluids', 11),
  (1, 'Thermal Properties of Matter', 11),
  (1, 'Thermodynamics', 11),
  (1, 'Kinetic Theory', 11),
  (1, 'Oscillations', 11),
  (1, 'Waves', 11),
  -- Physics (Class 12)
  (1, 'Electric Charges and Fields', 12),
  (1, 'Electrostatic Potential and Capacitance', 12),
  (1, 'Current Electricity', 12),
  (1, 'Moving Charges and Magnetism', 12),
  (1, 'Magnetism and Matter', 12),
  (1, 'Electromagnetic Induction', 12),
  (1, 'Alternating Current', 12),
  (1, 'Electromagnetic Waves', 12),
  (1, 'Ray Optics and Optical Instruments', 12),
  (1, 'Wave Optics', 12),
  (1, 'Dual Nature of Radiation and Matter', 12),
  (1, 'Atoms', 12),
  (1, 'Nuclei', 12),
  (1, 'Semiconductor Electronics', 12),

  -- Chemistry (Class 11)
  (2, 'Some Basic Concepts of Chemistry', 11),
  (2, 'Structure of Atom', 11),
  (2, 'Classification of Elements and Periodicity in Properties', 11),
  (2, 'Chemical Bonding and Molecular Structure', 11),
  (2, 'States of Matter', 11),
  (2, 'Thermodynamics', 11),
  (2, 'Equilibrium', 11),
  (2, 'Redox Reactions', 11),
  (2, 'Hydrogen', 11),
  (2, 'The s-Block Element', 11),
  (2, 'The p-Block Element', 11),
  (2, 'Organic Chemistry Some Basic Principles and Techniques', 11),
  (2, 'Hydrocarbons', 11),
  (2, 'Environmental Chemistry', 11),
  -- Chemistry (Class 12)
  (2, 'The Solid State', 12),
  (2, 'Solutions', 12),
  (2, 'Electrochemistry', 12),
  (2, 'Chemical Kinetics', 12),
  (2, 'Surface Chemistry', 12),
  (2, 'The p-Block Elements', 12),
  (2, 'The d- and f-Block Elements', 12),
  (2, 'Coordination Compounds', 12),
  (2, 'Haloalkanes and Haloarenes', 12),
  (2, 'Alcohols, Phenols and Ethers', 12),
  (2, 'Aldehydes, Ketones and Carboxylic Acids', 12),
  (2, 'Amines', 12),
  (2, 'Biomolecules', 12),
  (2, 'Polymers', 12),
  (2, 'Chemistry in Everyday Life', 12),

  -- Botany (Class 11 + 12)
  (3, 'The Living World', 11),
  (3, 'Biological Classification', 11),
  (3, 'Plant Kingdom', 11),
  (3, 'Morphology of Flowering Plants', 11),
  (3, 'Anatomy of Flowering Plants', 11),
  (3, 'Cell The Unit of Life', 11),
  (3, 'Biomolecules', 11),
  (3, 'Cell Cycle and Cell Division', 11),
  (3, 'Photosynthesis in Higher Plants', 11),
  (3, 'Respiration in Plants', 11),
  (3, 'Plant Growth and Development', 11),
  (3, 'Reproduction in Organisms', 12),
  (3, 'Sexual Reproduction in Flowering Plants', 12),
  (3, 'Principles of Inheritance and Variation', 12),
  (3, 'Molecular Basis of Inheritance', 12),
  (3, 'Evolution', 12),
  (3, 'Strategies for Enhancement in Food Production', 12),
  (3, 'Microbes in Human Welfare', 12),
  (3, 'Biotechnology Principles and Processes', 12),
  (3, 'Biotechnology and its Applications', 12),
  (3, 'Organisms and Populations', 12),
  (3, 'Ecosystem', 12),
  (3, 'Biodiversity and Conservation', 12),
  (3, 'Environmental Issues', 12),

  -- Zoology (Class 11 + 12)
  (4, 'Animal Kingdom', 11),
  (4, 'Structural Organisation in Animals', 11),
  (4, 'Digestive System', 11),
  (4, 'Breathing and Exchange of Gases', 11),
  (4, 'Body Fluids and Circulation', 11),
  (4, 'Excretory Products and Their Elimination', 11),
  (4, 'Locomotion and Movement', 11),
  (4, 'Neural Control and Coordination', 11),
  (4, 'Chemical Coordination and Integration', 11),
  (4, 'Human Reproduction', 12),
  (4, 'Reproductive Health', 12),
  (4, 'Human Health and Disease', 12),
  (4, 'Animal Husbandry', 12),
  (4, 'Human Genome Project', 12)
on conflict (subject_id, name) do nothing;

-- #genai - One-time production refresh (run manually in SQL editor).
-- truncate table questions restart identity cascade;
-- delete from chapters;
-- Re-run this full schema file after executing the two statements above.
