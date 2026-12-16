const bcrypt = require('bcryptjs');

function createSvgImage(label, bgStart, bgEnd, accent) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="440" viewBox="0 0 600 440">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgStart}"/>
        <stop offset="100%" stop-color="${bgEnd}"/>
      </linearGradient>
    </defs>
    <rect width="600" height="440" rx="24" fill="url(#g)"/>
    <circle cx="480" cy="95" r="76" fill="${accent}" opacity="0.14"/>
    <circle cx="120" cy="360" r="96" fill="${accent}" opacity="0.1"/>
    <rect x="200" y="120" width="200" height="160" rx="28" fill="#ffffff" opacity="0.88"/>
    <rect x="235" y="155" width="130" height="90" rx="16" fill="${accent}" opacity="0.2"/>
    <circle cx="300" cy="200" r="24" fill="${accent}"/>
    <text x="300" y="340" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="22" font-weight="700" fill="#1F242D">${label}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

async function buildSeedData(bcryptRounds = 10) {
  const now = Date.now();
  const hour = 3600 * 1000;

  const [adminHash, customerHash] = await Promise.all([
    bcrypt.hash('Admin@123', bcryptRounds),
    bcrypt.hash('Customer@123', bcryptRounds),
  ]);

  const users = [
    {
      id: 'usr-admin-1',
      name: 'Shashwat Kumar',
      email: 'admin@copper.store',
      passwordHash: adminHash,
      role: 'admin',
      createdAt: new Date(now - 30 * 24 * hour).toISOString(),
    },
    {
      id: 'usr-cust-1',
      name: 'Priya Sharma',
      email: 'customer@copper.store',
      passwordHash: customerHash,
      role: 'customer',
      createdAt: new Date(now - 20 * 24 * hour).toISOString(),
    },
    {
      id: 'usr-cust-2',
      name: 'Rahul Verma',
      email: 'rahul@copper.store',
      passwordHash: customerHash,
      role: 'customer',
      createdAt: new Date(now - 18 * 24 * hour).toISOString(),
    },
    {
      id: 'usr-cust-3',
      name: 'Ananya Singh',
      email: 'ananya@copper.store',
      passwordHash: customerHash,
      role: 'customer',
      createdAt: new Date(now - 15 * 24 * hour).toISOString(),
    },
  ];

  const products = [
    {
      id: 'prod-101',
      sku: 'SKU-0041',
      name: 'Wireless Earbuds Pro',
      description:
        'Active noise-canceling true wireless earbuds with 36-hour battery life, copper-tuned drivers, and USB-C fast charging.',
      price: 1299,
      category: 'Audio',
      stock: 3,
      imageUrl: createSvgImage('Wireless Earbuds', '#FFF3EB', '#F7DFCE', '#E86C3A'),
      createdAt: new Date(now - 14 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 2 * 24 * hour).toISOString(),
    },
    {
      id: 'prod-102',
      sku: 'SKU-0078',
      name: 'USB-C Hub 7-in-1',
      description:
        'Anodized aluminum 7-in-1 USB-C hub with 4K HDMI output, 100W PD pass-through, SD/TF card reader, and 3x USB 3.0 ports.',
      price: 899,
      category: 'Accessories',
      stock: 8,
      imageUrl: createSvgImage('USB-C Hub 7-in-1', '#EEF4FF', '#DAE6FA', '#3B6FD9'),
      createdAt: new Date(now - 13 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 2 * 24 * hour).toISOString(),
    },
    {
      id: 'prod-103',
      sku: 'SKU-0023',
      name: 'Ergonomic Laptop Stand',
      description:
        'Foldable CNC-machined aluminum laptop riser with 6 angle adjustments and ventilated cooling cutout for 11" to 17" laptops.',
      price: 1499,
      category: 'Workspace',
      stock: 2,
      imageUrl: createSvgImage('Laptop Stand', '#F4F1EA', '#E5DED0', '#9A6B3A'),
      createdAt: new Date(now - 12 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 1 * 24 * hour).toISOString(),
    },
    {
      id: 'prod-104',
      sku: 'SKU-0055',
      name: 'Braided HDMI Cable 2m',
      description:
        'Ultra-high-speed 48Gbps HDMI 2.1 braided nylon cable supporting 8K@60Hz and 4K@120Hz with gold-plated connectors.',
      price: 399,
      category: 'Cables',
      stock: 10,
      imageUrl: createSvgImage('HDMI Cable 2m', '#EDF7F1', '#D6EDE0', '#2E8B57'),
      createdAt: new Date(now - 11 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 1 * 24 * hour).toISOString(),
    },
    {
      id: 'prod-105',
      sku: 'SKU-0091',
      name: 'Magnetic Phone Stand',
      description:
        'Weighted desktop smartphone dock with 360-degree swivel hinge and anti-slip silicone base.',
      price: 349,
      category: 'Accessories',
      stock: 28,
      imageUrl: createSvgImage('Phone Stand', '#FFF6EE', '#F8E3D0', '#D95B2B'),
      createdAt: new Date(now - 10 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 3 * 24 * hour).toISOString(),
    },
    {
      id: 'prod-106',
      sku: 'SKU-0104',
      name: 'Weatherproof Laptop Sleeve',
      description:
        '14-inch padded microfiber sleeve with water-repellent recycled canvas shell and hidden accessory pocket.',
      price: 599,
      category: 'Workspace',
      stock: 22,
      imageUrl: createSvgImage('Laptop Sleeve', '#F3F0FA', '#E4DCF5', '#6E56CF'),
      createdAt: new Date(now - 9 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 3 * 24 * hour).toISOString(),
    },
    {
      id: 'prod-107',
      sku: 'SKU-0112',
      name: 'Desk Mouse Pad XL',
      description:
        'Extended 900x400mm micro-weave desk mat with stitched edges and natural rubber non-slip underside.',
      price: 249,
      category: 'Workspace',
      stock: 42,
      imageUrl: createSvgImage('Mouse Pad XL', '#F5F4F2', '#E5E2DC', '#475467'),
      createdAt: new Date(now - 8 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 4 * 24 * hour).toISOString(),
    },
    {
      id: 'prod-108',
      sku: 'SKU-0129',
      name: 'Tactile Mechanical Keyboard',
      description:
        '75% hot-swappable wireless mechanical keyboard with PBT keycaps, gasket mount, and warm copper rotary knob.',
      price: 3499,
      category: 'Peripherals',
      stock: 15,
      imageUrl: createSvgImage('Mech Keyboard', '#FFF1EA', '#F6D5C3', '#D95B2B'),
      createdAt: new Date(now - 7 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 2 * 24 * hour).toISOString(),
    },
    {
      id: 'prod-109',
      sku: 'SKU-0140',
      name: 'GaN 65W Dual Charger',
      description:
        'Compact 65W Gallium Nitride fast wall charger with dual USB-C PD ports for laptops, tablets, and phones.',
      price: 1699,
      category: 'Cables',
      stock: 19,
      imageUrl: createSvgImage('GaN 65W Charger', '#EEF7FA', '#D6EBF2', '#0E7490'),
      createdAt: new Date(now - 6 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 2 * 24 * hour).toISOString(),
    },
    {
      id: 'prod-110',
      sku: 'SKU-0158',
      name: 'Studio Monitor Headphones',
      description:
        'Over-ear closed-back studio headphones with 50mm neodymium drivers and memory-foam ear cushions.',
      price: 2799,
      category: 'Audio',
      stock: 11,
      imageUrl: createSvgImage('Studio Headphones', '#FDF2F4', '#F7DCE2', '#BE123C'),
      createdAt: new Date(now - 5 * 24 * hour).toISOString(),
      updatedAt: new Date(now - 1 * 24 * hour).toISOString(),
    },
  ];

  const orders = [
    {
      id: 'ORD-1084',
      customerId: 'usr-cust-1',
      customerName: 'Priya Sharma',
      customerEmail: 'customer@copper.store',
      items: [
        {
          productId: 'prod-101',
          sku: 'SKU-0041',
          name: 'Wireless Earbuds Pro',
          price: 1299,
          quantity: 1,
          lineTotal: 1299,
        },
      ],
      totalAmount: 1299,
      status: 'Pending',
      shippingAddress: '42 Indiranagar 100ft Rd, Bengaluru 560038',
      createdAt: new Date(now - 2 * hour).toISOString(),
      updatedAt: new Date(now - 2 * hour).toISOString(),
    },
    {
      id: 'ORD-1083',
      customerId: 'usr-cust-2',
      customerName: 'Rahul Verma',
      customerEmail: 'rahul@copper.store',
      items: [
        {
          productId: 'prod-105',
          sku: 'SKU-0091',
          name: 'Magnetic Phone Stand',
          price: 349,
          quantity: 1,
          lineTotal: 349,
        },
      ],
      totalAmount: 349,
      status: 'Shipped',
      shippingAddress: '18 Connaught Place, New Delhi 110001',
      createdAt: new Date(now - 14 * hour).toISOString(),
      updatedAt: new Date(now - 6 * hour).toISOString(),
    },
    {
      id: 'ORD-1082',
      customerId: 'usr-cust-3',
      customerName: 'Ananya Singh',
      customerEmail: 'ananya@copper.store',
      items: [
        {
          productId: 'prod-102',
          sku: 'SKU-0078',
          name: 'USB-C Hub 7-in-1',
          price: 899,
          quantity: 1,
          lineTotal: 899,
        },
      ],
      totalAmount: 899,
      status: 'Delivered',
      shippingAddress: '7B Bandra West, Mumbai 400050',
      createdAt: new Date(now - 28 * hour).toISOString(),
      updatedAt: new Date(now - 12 * hour).toISOString(),
    },
    {
      id: 'ORD-1081',
      customerId: 'usr-cust-1',
      customerName: 'Priya Sharma',
      customerEmail: 'customer@copper.store',
      items: [
        {
          productId: 'prod-106',
          sku: 'SKU-0104',
          name: 'Weatherproof Laptop Sleeve',
          price: 599,
          quantity: 1,
          lineTotal: 599,
        },
        {
          productId: 'prod-107',
          sku: 'SKU-0112',
          name: 'Desk Mouse Pad XL',
          price: 249,
          quantity: 2,
          lineTotal: 498,
        },
      ],
      totalAmount: 1097,
      status: 'Processing',
      shippingAddress: '42 Indiranagar 100ft Rd, Bengaluru 560038',
      createdAt: new Date(now - 46 * hour).toISOString(),
      updatedAt: new Date(now - 36 * hour).toISOString(),
    },
    {
      id: 'ORD-1080',
      customerId: 'usr-cust-2',
      customerName: 'Rahul Verma',
      customerEmail: 'rahul@copper.store',
      items: [
        {
          productId: 'prod-108',
          sku: 'SKU-0129',
          name: 'Tactile Mechanical Keyboard',
          price: 3499,
          quantity: 1,
          lineTotal: 3499,
        },
      ],
      totalAmount: 3499,
      status: 'Delivered',
      shippingAddress: '18 Connaught Place, New Delhi 110001',
      createdAt: new Date(now - 72 * hour).toISOString(),
      updatedAt: new Date(now - 48 * hour).toISOString(),
    },
  ];

  const carts = {
    'usr-cust-1': [
      { productId: 'prod-104', quantity: 1 },
      { productId: 'prod-107', quantity: 1 },
    ],
  };

  return {
    nextOrderNumber: 1085,
    users,
    products,
    carts,
    orders,
  };
}

module.exports = { buildSeedData };
