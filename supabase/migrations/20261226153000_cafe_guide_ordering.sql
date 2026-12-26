-- Update only unchanged lines from the six Café 1 launch guides. Leave
-- custom editorial copy, publication state, authors and dates alone.
do $guides$
declare
  edit record;
begin
  for edit in select * from (values
    ('italian-coffee-in-st-albans',
     $old$The café opens from 8am to 5pm, Monday to Friday, and closes on weekends and public holidays. Local delivery runs from 8:30am to 4:30pm for eligible addresses within half a mile. See the [contact and directions page](/contact) before visiting or use the website to start an order.$old$,
     $new$See our [contact and directions page](/contact) before visiting. To order coffee, [choose your service](/menu?category=drinks) and check the available times.$new$),
    ('halal-breakfast-st-albans',
     $old$Yes. Café 1's breakfast and Desi breakfast categories are served throughout the normal weekday opening hours, subject to availability. The café opens from 8am to 5pm, Monday to Friday, and closes at weekends and on public holidays.$old$,
     $new$Yes. Both breakfasts are available throughout our normal weekday service, subject to stock. See the [breakfast menu](/menu?category=breakfast) for choices.$new$),
    ('halal-breakfast-st-albans',
     $old$For local delivery, the service window is 8:30am to 4:30pm and the delivery address must be within half a mile. Collection, takeaway and dine-in use the wider café opening window.$old$,
     $new$Choose Delivery to check your postcode before picking dishes. You can also collect or dine in.$new$),
    ('office-delivery-crown-court',
     $old$Café 1 delivers to eligible addresses within half a mile of the café at St Albans Crown Court, AL1 3JU. This small service area is designed for nearby workplaces, chambers and other local customers who want breakfast, coffee or lunch without travelling across the city.$old$,
     $new$We deliver to eligible addresses near St Albans Crown Court, AL1 3JU. Check the office postcode before you collect everyone’s lunch requests.$new$),
    ('office-delivery-crown-court',
     $old$The website checks the delivery location before checkout. Being in a St Albans postcode does not automatically mean an address is inside the half-mile radius, so enter the complete delivery details rather than estimating the distance yourself.$old$,
     $new$Choose Delivery on the [Café 1 menu](/menu). Enter the full postcode and check the result. You can switch to collection or dine in without losing your basket.$new$),
    ('office-delivery-crown-court',
     $old$Delivery orders are available from 8:30am to 4:30pm, Monday to Friday, excluding public holidays. Café opening hours are slightly wider—8am to 5pm—so collection or takeaway may still be available when delivery has not started or has finished.$old$,
     $new$Check the available times at checkout before you commit to a lunch break. If you use a delivery partner, confirm the exact address, fees and arrival time in their app.$new$),
    ('office-delivery-crown-court',
     $old$1. Open the [Café 1 menu](/menu) and start an order.$old$,
     $new$1. Open the [Café 1 menu](/menu) and choose Delivery.$new$),
    ('office-delivery-crown-court',
     $old$2. Choose delivery and enter the complete address.$old$,
     $new$2. Enter the office postcode and check the result.$new$),
    ('office-delivery-crown-court',
     $old$3. Confirm the website accepts the location and shows an available time.$old$,
     $new$3. If the postcode is in range, continue with delivery.$new$),
    ('office-delivery-crown-court',
     $old$4. Add food and modifiers, checking dietary and allergen information.$old$,
     $new$4. Pick your dishes, check allergens and choose any extras.$new$),
    ('office-delivery-crown-court',
     $old$5. Review the delivery contact details, total and payment method before paying.$old$,
     $new$5. At checkout, enter the full address, confirm the time and review the total before paying.$new$),
    ('food-near-st-albans-crown-court',
     $old$## Breakfast from 8am$old$,
     $new$## All-day breakfast$new$),
    ('food-near-st-albans-crown-court',
     $old$The café opens at 8am on weekdays. Breakfast choices include cooked plates, Desi breakfast, parathas and omelettes. The breakfast categories remain available all day, subject to stock, so a delayed hearing or a later break does not automatically mean breakfast food has finished.$old$,
     $new$Breakfast choices include cooked plates, Desi breakfast, parathas and omelettes. You can order from the [breakfast menu](/menu?category=breakfast) throughout service, subject to stock.$new$),
    ('food-near-st-albans-crown-court',
     $old$Café 1 opens from 8am to 5pm, Monday to Friday. It closes on weekends and public holidays. Customers can dine in, take away, order online for collection or use eligible local delivery.$old$,
     $new$We serve food on weekdays, excluding public holidays. Check [today’s opening information](/contact) before travelling.$new$),
    ('food-near-st-albans-crown-court',
     $old$Delivery runs from 8:30am to 4:30pm within half a mile of the café. The website checks the address before checkout. If delivery is not available, collection remains an option during normal opening hours.$old$,
     $new$Dine in or collect at the café. For local delivery, choose Delivery and enter your postcode first.$new$),
    ('desi-breakfast-guide-st-albans',
     $old$Café 1 serves breakfast all day during normal opening hours. The café is open from 8am to 5pm, Monday to Friday, and closes on weekends and public holidays. Delivery starts at 8:30am and finishes at 4:30pm for eligible addresses within half a mile.$old$,
     $new$Café 1 serves breakfast throughout weekday service, subject to availability. Choose [breakfast](/menu?category=breakfast) and check the available times before ordering.$new$),
    ('quick-weekday-lunch-st-albans',
     $old$The café is open to the public at Bricket Road, St Albans AL1 3JU. Collection, takeaway and dine-in operate from 8am to 5pm, Monday to Friday, excluding public holidays.$old$,
     $new$The café is open to the public at Bricket Road, St Albans AL1 3JU. Check our [opening hours](/contact) before travelling.$new$),
    ('quick-weekday-lunch-st-albans',
     $old$Delivery is available from 8:30am to 4:30pm for addresses within half a mile. Enter the complete address so the website can check eligibility. Current minimum order values, fees and available slots appear during checkout.$old$,
     $new$Choose Delivery and enter your postcode on the [menu](/menu). Check the minimum order, fees and available slots before you pay.$new$)
  ) as revisions(slug, original, replacement)
  loop
    update public.blog_posts p
    set body_md = replace(p.body_md, E'\n' || edit.original || E'\n', E'\n' || edit.replacement || E'\n')
    where p.slug = edit.slug and p.author = 'Café 1 St Albans team'
      and strpos(p.body_md, E'\n' || edit.original || E'\n') > 0;
  end loop;
end;
$guides$;

update public.blog_posts
set excerpt = 'Check delivery to your office, plan a group order and choose a time for breakfast or lunch.'
where slug = 'office-delivery-crown-court'
  and author = 'Café 1 St Albans team'
  and excerpt = 'How nearby offices can order Café 1 breakfast, coffee and halal lunch for delivery within half a mile of AL1 3JU.';
