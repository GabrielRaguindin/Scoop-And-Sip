// Prices in PHP. Items with a `note` need confirmation before launch.
const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const item = (category, name, prices, note) => ({ id: `${slug(category)}-${slug(name)}`, category, name, prices, ...(note && { note }) });
const priced = (category, pairs, note) => pairs.map(([name, price]) => item(category, name, { default: price }, note));
const sized = (category, small, large, names) => names.map((name) => item(category, name, { '16oz': small, '22oz': large }));
const flag = (items, notes) => items.map((i) => (notes[i.name] ? { ...i, note: notes[i.name] } : i));

const SPELLING = 'Spelling as printed on the board; confirm';
const coffee = ['Cafe Latte', 'Caramel Machiato', 'White Mochaccino'];
const coffeeNotes = { 'Caramel Machiato': SPELLING, 'White Mochaccino': SPELLING };
const GROUP = 'Group size (2-3 persons); confirm against other fries items';

export const MENU_SEED = [
  ...priced('Rice Meals', [['Shanghai Rice', 89], ['Siomai Rice', 99], ['Longa Rice', 99], ['Hotdog Rice', 99], ['Tocino Rice', 119], ['Tapa Rice', 129], ['Sisig Rice', 149]]),
  ...priced('Sandwiches', [['Regular Burger', 99], ['Cheese Burger', 109], ['Hotdog Sandwich', 119], ['Tuna Sandwich', 139], ['Club House Sandwich', 220]]),
  ...flag(priced('Waffles', [['Plain Waffles', 49], ['Tsoko Waffles', 69], ['Yema Krema', 69], ['Ube Yummy', 69], ['Egg Drop Waffles', 69], ['Tuna Luna', 89], ['Ham & Cheese', 89]]),
    { 'Plain Waffles': 'Board header reads "Wafflo Waffles"; confirm' }),
  ...priced('Pasta', [['Spaghetti', 120], ['Carbonara', 120], ['Creamy Pesto', 130], ['Pizza Pasta', 130], ['Garlic Truffle', 140]]),
  ...flag(priced('Snacks', [['Fries Regular', 89], ['Fries Overload', 139], ['Jumbo Siomai', 69], ['Shanghai', 69], ['Stick & Fries (2-3 Persons)', 180], ['Nachos Supreme', 199], ['Nacho Fries (2-3 Persons)', 220]]),
    { 'Stick & Fries (2-3 Persons)': GROUP, 'Nacho Fries (2-3 Persons)': GROUP }),
  ...sized('Milk Tea', 58, 78, ['Okinawa', 'Cheese Cake', 'Cookies & Cream', 'Dark Chocolate', 'Hersheys', 'Matcha', 'Red Velvet', 'Salted Caramel', 'Taro', 'Biscoff', 'Wintermelon']),
  ...sized('Frappe', 78, 88, ['Cheese Cake', 'Creamy Avocado', 'Cookies & Cream', 'Double Chocolate', 'Matcha', 'Rocky Road', 'Strawberry', 'Biscoff']),
  ...sized('Matcha Series', 78, 88, ['Matcha Caramel', 'Matcha Chocolate', 'Matcha Strawberry', 'Matcha Cream Taro']),
  ...flag(sized('Coffee Frappe', 98, 108, coffee), coffeeNotes),
  ...sized('Iced Latte', 68, 88, ['Matcha', 'Red Velvet', 'Salted Caramel', 'Strawberry', 'Taro', 'Biscoff']),
  ...flag(sized('Iced Coffee', 68, 78, coffee), coffeeNotes),
  ...flag(priced('Hot Coffee', [['Brewed Coffee', 48], ['Caramel Machiato', 58], ['White Machaccino', 58], ['Cafe Latte', 58]]),
    { 'Caramel Machiato': SPELLING, 'White Machaccino': 'Printed "Machaccino" here but "Mochaccino" elsewhere; confirm' }),
  ...priced('Hot Choco', [['Double Choco', 58], ['Dark Chocolate', 58], ['Rocky Road', 58]]),
  ...priced('Float & Ice Cream', [['Ice Cream Small', 25], ['Sweet Cone', 35], ['Coke Float 16oz', 49], ['Chuckie Float 16oz', 65]]),
  ...flag(priced('Add-ons', [['Tapioca Pearl', 10], ['Fruity Jelly', 15], ['Nata', 15], ['Cream Cheese', 15], ['Cream Puff', 15], ['Crushed Oreo', 15]]),
    { 'Tapioca Pearl': 'Only add-on at 10 (others 15); confirm' }),
];
