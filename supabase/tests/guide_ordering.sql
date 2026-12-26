begin;
select plan(3);
select is((select count(*) from public.blog_posts where slug in (
  'italian-coffee-in-st-albans','halal-breakfast-st-albans','office-delivery-crown-court',
  'food-near-st-albans-crown-court','desi-breakfast-guide-st-albans','quick-weekday-lunch-st-albans'
) and published and (body_md || excerpt) !~* '(half a mile|half-mile|8am|5pm|8:30am|4:30pm)'),
6::bigint, 'all six sample guides remain published without superseded service promises');
select ok((select body_md like '%choose Delivery.%Enter the office postcode%Pick your dishes%enter the full address%'
  from public.blog_posts where slug='office-delivery-crown-court'),
  'office guide starts with a postcode and takes full address at checkout');
select ok((select body_md like '%/menu?category=drinks%'
  from public.blog_posts where slug='italian-coffee-in-st-albans'),
  'coffee guide goes directly to the drinks section');
select * from finish();
rollback;
