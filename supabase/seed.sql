-- Menu from the flyer.
-- One block, so the temporary table survives in the Supabase SQL Editor. Safe to re-run.
do $$
begin
  insert into public.categories (name, sort_order) values
    ('Food', 1), ('Proteins and extras', 2), ('Drinks', 3)
  on conflict (name) do nothing;

  create temporary table seed (cat text, item text, variant text, price int, units int) on commit drop;
  insert into seed values
    ('Food','Rice','1 serving',1000,1), ('Food','Rice','1 plate',2000,2),
    ('Food','Spaghetti','1 serving',1000,1), ('Food','Spaghetti','1 plate',2000,2),
    ('Food','Noodles','Regular',2000,1),
    ('Proteins and extras','Extra egg (noodles)','Each',500,1),
    ('Proteins and extras','Big chicken','Each',2000,1),
    ('Proteins and extras','Small chicken','Each',1000,1),
    ('Proteins and extras','Beef','Each',1000,1),
    ('Proteins and extras','Egg','Fried or boiled',500,1),
    ('Proteins and extras','Sausage','Each',500,1),
    ('Proteins and extras','Moi moi','Plain',300,1),
    ('Proteins and extras','Moi moi with egg','Each',500,1),
    ('Proteins and extras','Salad','Each',500,1),
    ('Drinks','Soft drink','Each',600,1), ('Drinks','Malt drink','Each',700,1),
    ('Drinks','Fayrouz','Each',800,1), ('Drinks','Chivita','Each',2400,1),
    ('Drinks','Chi Exotic','Each',2000,1);

  insert into public.menu_items (category_id, name)
  select distinct c.id, s.item from seed s join public.categories c on c.name = s.cat
  on conflict (name) do nothing;

  insert into public.menu_variants (menu_item_id, name, price, stock_units)
  select i.id, s.variant, s.price, s.units from seed s join public.menu_items i on i.name = s.item
  on conflict (menu_item_id, name) do nothing;
end $$;

select i.name, v.name as variant, v.price
from public.menu_items i join public.menu_variants v on v.menu_item_id = i.id
order by i.id, v.price;
