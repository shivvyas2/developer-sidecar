import { describe, expect, it, test } from 'vitest'
import { applySchema, describeChange, isSchemaFile, type SchemaTable } from '../src'

const play = (...sql: string[]) => sql.reduce<SchemaTable[]>((t, s, i) => applySchema(t, s, `migrations/${i + 1}.sql`), [])
const cols = (t: SchemaTable) => t.columns.map((c) => `${c.name} ${c.type}`)

describe('applySchema', () => {
  it('reads tables, columns and links, whatever the quoting', () => {
    const [customers, orders] = play(`
      create table public.customers (id uuid primary key default gen_random_uuid(), email text not null unique);
      CREATE TABLE IF NOT EXISTS "orders" (
        id bigserial PRIMARY KEY,
        customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE, -- who, and when
        total numeric(10, 2) DEFAULT 0,
        key text,
        CONSTRAINT positive CHECK (total >= 0),
        UNIQUE (customer_id, id)
      );`)
    expect(cols(customers!)).toEqual(['id uuid', 'email text'])
    expect(cols(orders!)).toEqual(['id bigserial', 'customer_id uuid', 'total numeric(10, 2)', 'key text'])
    expect(orders!.links).toEqual(['customers'])
  })
  it('plays later files over earlier ones', () => {
    const [t] = play('create table a (id int, old text, n int)', 'alter table a add column x text, drop column old; alter table a rename column n to total; alter table a alter column total type bigint using total::bigint',
      'alter table a rename to b; alter table b add constraint fk foreign key (x) references people(id)')
    expect(t).toMatchObject({ name: 'b', links: ['people'], file: 'migrations/3.sql' })
    expect(cols(t!)).toEqual(['id int', 'total bigint', 'x text'])
    expect(play('create table a (id int)', 'drop table if exists a cascade')).toEqual([])
  })
  it('is not fooled by comments, strings or function bodies', () => {
    expect(play(`-- create table no (id int);
      /* drop table a; */ insert into a values ('create table no2 (id int); it''s');
      create function f() returns void as $$ begin create table no3 (id int); end $$ language plpgsql;`)).toEqual([])
  })
  it('playing a file twice changes nothing', () => {
    const sql = 'create table a (id int); alter table a add column x text'
    expect(play(sql, sql)[0]!.columns).toHaveLength(2)
  })
  it('reads Prisma models', () => {
    const t = applySchema([], 'model User {\n  id Int @id\n  orders Order[]\n}\nmodel Order {\n  id Int @id\n  userId Int\n  user User @relation(fields: [userId], references: [id])\n  @@index([userId])\n}', 'prisma/schema.prisma')
    expect(t.map((x) => [x.name, x.columns.map((c) => c.name), x.links])).toEqual([['User', ['id'], []], ['Order', ['id', 'userId'], ['User']]])
  })
})

test.each([
  ['create table orders (id int)', 'Making a table for orders', false],
  ['alter table orders add column discount int default 0', 'Adding discount to orders', false],
  ['alter table orders add discount int not null', /can't be blank/, true],
  ['alter table orders drop column note', 'Removing note from orders, with everything stored in it', true],
  ['create table a (id int); drop table orders', 'Deleting the orders table and everything in it (and 1 more change)', true],
  ['create table a (id int); alter table a add x int not null; alter table a drop column id', 'Making a table for a', false],
  ['create table a (id int); alter table orders rename column note to memo', /^Renaming note/, true],
  ['alter table orders rename column note to memo', /code using the old name/, true],
  ['truncate orders', 'Emptying the orders table', true],
  ['delete from orders', 'Emptying the orders table', true],
])('%s', (sql, text, risky) => {
  const got = describeChange(sql)!
  if (typeof text === 'string') expect(got.text).toBe(text)
  else expect(got.text).toMatch(text)
  expect(got.risky).toBe(risky)
})
test.each(['delete from orders where id = 1', 'select 1', 'alter table orders drop constraint fk', 'alter table orders enable row level security'])('%s says nothing', (sql) => expect(describeChange(sql)).toBeNull())

test.each([
  ['supabase/migrations/1_init.sql', true], ['src/main/resources/db/migration/V2__x.sql', true], ['prisma/schema.prisma', true], ['db/schema.sql', true],
  ['migrations/1.down.sql', false], ['supabase/seed.sql', false], ['reports/top.sql', false],
])('%s is a schema file: %s', (rel, yes) => expect(isSchemaFile(rel)).toBe(yes))
