const path = require("path");
const bcrypt = require("bcryptjs");
const dotenv = require("dotenv");
require("colors");

dotenv.config({ path: path.join(__dirname, "../../.env") });
const { PrismaClient } = require("@prisma/client");

// Seeder uses raw unscoped Prisma client directly so it can populate multiple tenants cleanly
const prisma = new PrismaClient();

// ─────────────────────────────────────────────────────────────
// 1. DESTROY DATA (respects FK dependency order)
// ─────────────────────────────────────────────────────────────
const destroyData = async () => {
  try {
    console.log("Cleaning database tables...".yellow);

    await prisma.stripeWebhookEvent.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.notification.deleteMany();
    await prisma.couponRedemption.deleteMany();
    await prisma.refreshToken.deleteMany();
    await prisma.inventoryReservation.deleteMany();
    await prisma.cartItem.deleteMany();
    await prisma.cart.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.review.deleteMany();
    await prisma.wishlistItem.deleteMany();
    await prisma.address.deleteMany();
    await prisma.apiPermission.deleteMany();
    await prisma.apiKey.deleteMany();
    await prisma.productVariant.deleteMany();
    await prisma.product.deleteMany();
    await prisma.subCategory.deleteMany();
    await prisma.category.deleteMany();
    await prisma.brand.deleteMany();
    await prisma.coupon.deleteMany();
    await prisma.organizationMember.deleteMany();
    await prisma.organization.deleteMany();
    await prisma.tenantMembership.deleteMany();
    await prisma.subscription.deleteMany();
    await prisma.tenant.deleteMany();
    await prisma.plan.deleteMany();
    await prisma.user.deleteMany();

    console.log("All previous data wiped cleanly!".red.inverse);
    if (process.argv[2] === "-d") {
      process.exit(0);
    }
  } catch (error) {
    console.error("Error destroying data:".red, error);
    if (process.argv[2] === "-d") {
      process.exit(1);
    }
    throw error;
  }
};

// ─────────────────────────────────────────────────────────────
// 2. INSERT MULTI-TENANT SAAS + B2B SEED DATA
// ─────────────────────────────────────────────────────────────
const insertData = async () => {
  try {
    console.log("Starting Multi-Tenant SaaS + B2B database seeding...".cyan.bold);

    // 0. SaaS Plans (Free, Pro, Enterprise)
    const freePlan = await prisma.plan.create({
      data: {
        code: "free",
        name: "Starter Free",
        description: "Launch your first storefront with pooled isolation and essential commerce tools.",
        priceMonthlyCents: 0,
        priceYearlyCents: 0,
        maxProducts: 25,
        maxStaff: 2,
        maxOrganizations: 1,
        maxOrdersPerMonth: 100,
        customDomainEnabled: false,
        b2bEnabled: false,
        analyticsEnabled: false,
        rateLimitRps: 20,
        features: [
          "Up to 25 products",
          "2 team seats",
          "100 orders/month",
          "Row-Level Security isolation",
          "Stripe Checkout & COD",
        ],
      },
    });

    const proPlan = await prisma.plan.create({
      data: {
        code: "pro",
        name: "Growth Pro",
        description: "Scale multi-store commerce with B2B organization workspaces, approval workflows, and analytics.",
        priceMonthlyCents: 4900,
        priceYearlyCents: 47000,
        maxProducts: 500,
        maxStaff: 15,
        maxOrganizations: 25,
        maxOrdersPerMonth: 5000,
        customDomainEnabled: true,
        b2bEnabled: true,
        analyticsEnabled: true,
        rateLimitRps: 100,
        features: [
          "Up to 500 products",
          "15 team seats",
          "25 B2B client organizations with budgets & approvals",
          "5,000 orders/month",
          "Custom domain & real-time analytics",
          "Stripe Billing Portal & Webhooks",
        ],
      },
    });

    await prisma.plan.create({
      data: {
        code: "enterprise",
        name: "Enterprise Bridge",
        description: "Dedicated database silo bridge option, unlimited B2B workspaces, and priority SLA.",
        priceMonthlyCents: 19900,
        priceYearlyCents: 190000,
        maxProducts: 50000,
        maxStaff: 500,
        maxOrganizations: 1000,
        maxOrdersPerMonth: 500000,
        customDomainEnabled: true,
        b2bEnabled: true,
        analyticsEnabled: true,
        rateLimitRps: 500,
        features: [
          "50,000+ products & 500 staff seats",
          "Bridge/Silo database isolation option",
          "1,000 B2B organizations & PO invoicing",
          "Dedicated rate limits (500 RPS)",
          "Full audit trails & SLA",
        ],
      },
    });

    console.log("3 SaaS Plans (Free, Pro, Enterprise) seeded.".green);

    // 1. Seed 2 Isolated Tenants
    const flagshipTenant = await prisma.tenant.create({
      data: {
        name: "ShopVerse Flagship",
        slug: "shopverse",
        tagline: "Curated Hardware & Editorial Commerce",
        description: "Flagship multi-tenant storefront powered by ShopVerse SaaS.",
        primaryColor: "#111827",
        currency: "USD",
        isolationTier: "pool",
        status: "active",
      },
    });

    const secondTenant = await prisma.tenant.create({
      data: {
        name: "TechVault Studio",
        slug: "techvault",
        tagline: "Precision Creator Accessories",
        description: "Independent second tenant storefront for multi-tenant isolation verification.",
        primaryColor: "#0f766e",
        currency: "USD",
        isolationTier: "pool",
        status: "active",
      },
    });

    // Subscriptions for both tenants
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    await prisma.subscription.create({
      data: {
        tenantId: flagshipTenant.id,
        planId: proPlan.id,
        status: "active",
        billingInterval: "monthly",
        currentPeriodStart: new Date(now - 5 * dayMs),
        currentPeriodEnd: new Date(now + 25 * dayMs),
      },
    });

    await prisma.subscription.create({
      data: {
        tenantId: secondTenant.id,
        planId: freePlan.id,
        status: "active",
        billingInterval: "monthly",
        currentPeriodStart: new Date(now - 2 * dayMs),
        currentPeriodEnd: new Date(now + 28 * dayMs),
      },
    });

    console.log("2 Tenants (shopverse [Pro], techvault [Free]) seeded.".green);

    // 2. Users (Pre-verified for demo & E2E)
    const adminPassword = await bcrypt.hash("adminpassword123", 12);
    const managerPassword = await bcrypt.hash("managerpassword123", 12);
    const userPassword = await bcrypt.hash("userpassword123", 12);
    const vaultPassword = await bcrypt.hash("vaultpassword123", 12);

    const adminUser = await prisma.user.create({
      data: {
        name: "Admin User",
        slug: "admin-user",
        email: "admin@gmail.com",
        phone: "+201001112233",
        password: adminPassword,
        role: "admin",
        active: true,
        isEmailVerified: true,
      },
    });

    const managerUser = await prisma.user.create({
      data: {
        name: "Manager User",
        slug: "manager-user",
        email: "manager@gmail.com",
        phone: "+201004445566",
        password: managerPassword,
        role: "manager",
        active: true,
        isEmailVerified: true,
      },
    });

    const standardUser = await prisma.user.create({
      data: {
        name: "Ahmed Saad",
        slug: "ahmed-saad",
        email: "ahmed@gmail.com",
        phone: "01012345678",
        password: userPassword,
        role: "user",
        active: true,
        isEmailVerified: true,
      },
    });

    const vaultOwner = await prisma.user.create({
      data: {
        name: "TechVault Owner",
        slug: "techvault-owner",
        email: "owner@techvault.io",
        phone: "+201009998877",
        password: vaultPassword,
        role: "admin",
        active: true,
        isEmailVerified: true,
      },
    });

    // Tenant Memberships
    await prisma.tenantMembership.createMany({
      data: [
        { tenantId: flagshipTenant.id, userId: adminUser.id, role: "owner" },
        { tenantId: flagshipTenant.id, userId: managerUser.id, role: "manager" },
        { tenantId: flagshipTenant.id, userId: standardUser.id, role: "customer" },
        { tenantId: secondTenant.id, userId: vaultOwner.id, role: "owner" },
      ],
    });

    // B2B Organization Workspace inside ShopVerse Flagship
    const acmeOrg = await prisma.organization.create({
      data: {
        tenantId: flagshipTenant.id,
        name: "Acme Corp Egypt",
        slug: "acme-corp",
        taxId: "EG-304-882-910",
        billingEmail: "procurement@acmecorp.eg",
        monthlyBudgetCents: 500000, // $5,000/month
        spentThisMonthCents: 109900, // $1,099 spent
        approvalThresholdCents: 50000, // Orders > $500 require approval
        isActive: true,
      },
    });

    await prisma.organizationMember.createMany({
      data: [
        {
          tenantId: flagshipTenant.id,
          organizationId: acmeOrg.id,
          userId: standardUser.id,
          role: "org_owner",
          spendingLimitCents: 250000,
        },
        {
          tenantId: flagshipTenant.id,
          organizationId: acmeOrg.id,
          userId: adminUser.id,
          role: "approver",
          spendingLimitCents: 500000,
        },
      ],
    });

    // Saved default address for standard customer
    await prisma.address.createMany({
      data: [
        {
          userId: standardUser.id,
          alias: "Home",
          details: "14 Nile Corniche, Zamalek",
          phone: "01012345678",
          city: "Cairo",
          postalCode: "11211",
          isDefault: true,
        },
        {
          userId: standardUser.id,
          alias: "Office",
          details: "Smart Village Bldg B4, 6th of October",
          phone: "01098765432",
          city: "Giza",
          postalCode: "12577",
          isDefault: false,
        },
      ],
    });

    console.log("Users, Memberships, B2B Organization & addresses seeded.".green);

    // 3. Categories (Tenant 1: ShopVerse)
    const tid = flagshipTenant.id;
    const categoryDefs = [
      { name: "Electronics", slug: "electronics", image: "sv-cat-electronics.jpg" },
      { name: "Mobiles & Tablets", slug: "mobiles", image: "sv-cat-mobiles.jpg" },
      { name: "Laptops & Computers", slug: "laptops", image: "sv-cat-laptops.jpg" },
      { name: "Fashion & Bags", slug: "fashion", image: "sv-cat-fashion.jpg" },
      { name: "Men Clothes", slug: "men-clothes", image: "sv-cat-menswear.jpg" },
      { name: "Jewelry & Luxury", slug: "jewelry", image: "sv-cat-jewelry.jpg" },
      { name: "Gaming & Consoles", slug: "gaming", image: "sv-cat-gaming.jpg" },
    ];

    const categoryMap = {};
    for (const cat of categoryDefs) {
      const created = await prisma.category.create({ data: { ...cat, tenantId: tid } });
      categoryMap[cat.slug] = created;
    }

    // Subcategories (Tenant 1)
    const subCategoryDefs = [
      {
        name: "Audio & Headphones",
        slug: "audio-headphones",
        description: "Studio monitors, noise-canceling headphones, and wireless earbuds",
        image: "sv-sub-audio.jpg",
        categorySlug: "electronics",
      },
      {
        name: "Storage & Drives",
        slug: "storage-drives",
        description: "High-speed portable SSDs, external hard drives, and flash storage",
        image: "sv-sub-storage.jpg",
        categorySlug: "electronics",
      },
      {
        name: "Smartphones",
        slug: "smartphones",
        description: "Latest 5G flagship smartphones with advanced AI and cameras",
        image: "sv-sub-phones.jpg",
        categorySlug: "mobiles",
      },
      {
        name: "Mobile Accessories",
        slug: "mobile-accessories",
        description: "Fast wireless chargers, protective cases, and premium cables",
        image: "sv-sub-phones.jpg",
        categorySlug: "mobiles",
      },
      {
        name: "Ultrabooks & MacBooks",
        slug: "ultrabooks-macbooks",
        description: "Thin, lightweight productivity laptops with all-day battery life",
        image: "sv-sub-laptops.jpg",
        categorySlug: "laptops",
      },
      {
        name: "Workstation & Desktops",
        slug: "workstation-desktops",
        description: "High-performance workstations for creators and developers",
        image: "sv-sub-laptops.jpg",
        categorySlug: "laptops",
      },
      {
        name: "Backpacks & Luggage",
        slug: "backpacks-luggage",
        description: "Durable travel backpacks, waterproof laptop bags, and luggage",
        image: "sv-sub-bags.jpg",
        categorySlug: "fashion",
      },
      {
        name: "Men T-Shirts & Tops",
        slug: "men-tshirts-tops",
        description: "Premium breathable cotton t-shirts, casual polos, and tees",
        image: "sv-sub-tees.jpg",
        categorySlug: "men-clothes",
      },
      {
        name: "Men Jackets & Outerwear",
        slug: "men-jackets-outerwear",
        description: "Windproof winter jackets, thermal parkas, and outdoor coats",
        image: "sv-sub-jackets.jpg",
        categorySlug: "men-clothes",
      },
      {
        name: "Fine Rings & Diamonds",
        slug: "fine-rings-diamonds",
        description: "Solid 18K gold diamond rings, micropave wedding bands",
        image: "sv-sub-rings.jpg",
        categorySlug: "jewelry",
      },
      {
        name: "Gaming Gear & Peripherals",
        slug: "gaming-gear-peripherals",
        description: "Mechanical keyboards, ergonomic gaming mice, and pro headsets",
        image: "sv-sub-gaming.jpg",
        categorySlug: "gaming",
      },
    ];

    const subCategoryMap = {};
    for (const sub of subCategoryDefs) {
      const parentCategory = categoryMap[sub.categorySlug];
      if (parentCategory) {
        const created = await prisma.subCategory.create({
          data: {
            tenantId: tid,
            name: sub.name,
            slug: sub.slug,
            description: sub.description,
            image: sub.image,
            categoryId: parentCategory.id,
          },
        });
        subCategoryMap[sub.slug] = created;
      }
    }

    // 4. Brands (Tenant 1)
    const brandDefs = [
      { name: "Apple", slug: "apple", image: "sv-brand-apple.svg" },
      { name: "Samsung", slug: "samsung", image: "sv-brand-samsung.svg" },
      { name: "Sony", slug: "sony", image: "sv-brand-sony.svg" },
      { name: "Nike", slug: "nike", image: "sv-brand-nike.svg" },
      { name: "Western Digital", slug: "western-digital", image: "sv-brand-wd.svg" },
      { name: "Dell", slug: "dell", image: "sv-brand-dell.svg" },
      { name: "Tiffany & Co.", slug: "tiffany-co", image: "sv-brand-tiffany.svg" },
      { name: "Razer", slug: "razer", image: "sv-brand-razer.svg" },
    ];

    const brandMap = {};
    for (const b of brandDefs) {
      const created = await prisma.brand.create({ data: { ...b, tenantId: tid } });
      brandMap[b.slug] = created;
    }

    // 5. Products (Tenant 1)
    const productCatalog = [
      {
        title: "Apple MacBook Air 13.6-Inch M2 Chip 256GB SSD",
        slug: "apple-macbook-air-13.6-inch-m2-chip",
        description:
          "The redesigned MacBook Air is more portable than ever and weighs just 2.7 pounds. Supercharged by the M2 chip, it offers up to 18 hours of battery life, a stunning 13.6-inch Liquid Retina display, 1080p FaceTime HD camera, and MagSafe 3 charging port.",
        quantity: 45,
        sold: 28,
        price: 1199,
        priceAfterDiscount: 1099,
        colors: ["Midnight", "Space Gray", "Silver", "Starlight"],
        imageCover: "sv-macbook-air-m2.jpg",
        images: ["sv-macbook-air-m2.jpg"],
        categorySlug: "laptops",
        subCategorySlug: "ultrabooks-macbooks",
        brandSlug: "apple",
        ratingsAverage: 5.0,
        ratingsQuantity: 1,
        variants: [
          { sku: "MBA-M2-MID-256", color: "Midnight", storage: "256GB", price: 1099, quantity: 20 },
          { sku: "MBA-M2-MID-512", color: "Midnight", storage: "512GB", price: 1299, quantity: 15 },
          { sku: "MBA-M2-SLV-512", color: "Silver", storage: "512GB", price: 1299, quantity: 10 },
        ],
      },
      {
        title: "Apple iPhone 15 Pro Max 256GB Natural Titanium",
        slug: "apple-iphone-15-pro-max-256gb",
        description:
          "Forged in aerospace-grade titanium design with textured matte-glass back. Groundbreaking A17 Pro chip brings console-quality gaming. 48MP Main camera with 5x optical zoom and customizable Action Button.",
        quantity: 50,
        sold: 62,
        price: 1199,
        priceAfterDiscount: 1149,
        colors: ["Natural Titanium", "Blue Titanium", "White Titanium", "Black Titanium"],
        imageCover: "sv-iphone-15-pro-max.jpg",
        images: ["sv-iphone-15-pro-max.jpg"],
        categorySlug: "mobiles",
        subCategorySlug: "smartphones",
        brandSlug: "apple",
        ratingsAverage: 5.0,
        ratingsQuantity: 1,
        variants: [
          { sku: "IP15PM-NAT-256", color: "Natural Titanium", storage: "256GB", price: 1149, quantity: 25 },
          { sku: "IP15PM-NAT-512", color: "Natural Titanium", storage: "512GB", price: 1349, quantity: 15 },
          { sku: "IP15PM-BLK-1TB", color: "Black Titanium", storage: "1TB", price: 1549, quantity: 10 },
        ],
      },
      {
        title: "Samsung Galaxy S24 Ultra 5G AI Smartphone 512GB",
        slug: "samsung-galaxy-s24-ultra-5g-ai",
        description:
          "Unleash new levels of creativity and productivity with Galaxy AI. 200MP camera system with Quad Telephoto zoom, built-in S Pen, Snapdragon 8 Gen 3 processor, and Corning Gorilla Armor titanium frame.",
        quantity: 35,
        sold: 41,
        price: 1299,
        priceAfterDiscount: 1199,
        colors: ["Titanium Black", "Titanium Gray", "Titanium Violet"],
        imageCover: "sv-galaxy-s24-ultra.jpg",
        images: ["sv-galaxy-s24-ultra.jpg"],
        categorySlug: "mobiles",
        subCategorySlug: "smartphones",
        brandSlug: "samsung",
        ratingsAverage: 4.8,
        ratingsQuantity: 1,
        variants: [
          { sku: "S24U-BLK-256", color: "Titanium Black", storage: "256GB", price: 1099, quantity: 15 },
          { sku: "S24U-GRY-512", color: "Titanium Gray", storage: "512GB", price: 1199, quantity: 20 },
        ],
      },
      {
        title: "Sony WH-1000XM5 Wireless Noise-Cancelling Headphones",
        slug: "sony-wh-1000xm5-wireless-noise-cancelling",
        description:
          "Two processors and eight microphones create unparalleled active noise cancellation. Crystal-clear hands-free calling with 4 beamforming mics and up to 30-hour battery life with quick charge capability.",
        quantity: 80,
        sold: 55,
        price: 399,
        priceAfterDiscount: 349,
        colors: ["Black", "Silver", "Midnight Blue"],
        imageCover: "sv-sony-wh1000xm5.jpg",
        images: ["sv-sony-wh1000xm5.jpg"],
        categorySlug: "electronics",
        subCategorySlug: "audio-headphones",
        brandSlug: "sony",
        ratingsAverage: 0,
        ratingsQuantity: 0,
      },
      {
        title: "WD 2TB Elements Portable High-Speed USB 3.0 Drive",
        slug: "wd-2tb-elements-portable-usb-3.0",
        description:
          "Universal compatibility with USB 3.0 and USB 2.0 devices. High-capacity storage in a compact, durable lightweight design engineered for shock tolerance and long-term reliability.",
        quantity: 110,
        sold: 76,
        price: 89,
        priceAfterDiscount: 79,
        colors: ["Matte Black"],
        imageCover: "sv-wd-2tb-drive.jpg",
        images: ["sv-wd-2tb-drive.jpg"],
        categorySlug: "electronics",
        subCategorySlug: "storage-drives",
        brandSlug: "western-digital",
        ratingsAverage: 0,
        ratingsQuantity: 0,
        variants: [
          { sku: "WD-ELM-1TB", color: "Matte Black", storage: "1TB", price: 59, quantity: 50 },
          { sku: "WD-ELM-2TB", color: "Matte Black", storage: "2TB", price: 79, quantity: 40 },
          { sku: "WD-ELM-4TB", color: "Matte Black", storage: "4TB", price: 129, quantity: 20 },
        ],
      },
      {
        title: "Nike Elite Pro All-Weather Travel & Laptop Backpack",
        slug: "nike-elite-pro-all-weather-backpack",
        description:
          "Water-resistant coating with padded breathable mesh shoulder straps. Dedicated padded compartment fits up to 16-inch laptops with side water-bottle pockets and quick-access top storage.",
        quantity: 65,
        sold: 39,
        price: 85,
        priceAfterDiscount: 72,
        colors: ["Navy Blue", "Stealth Black", "Olive Drab"],
        imageCover: "sv-nike-backpack.jpg",
        images: ["sv-nike-backpack.jpg"],
        categorySlug: "fashion",
        subCategorySlug: "backpacks-luggage",
        brandSlug: "nike",
        ratingsAverage: 0,
        ratingsQuantity: 0,
      },
      {
        title: "Nike Dri-FIT Slim Premium Cotton Athletic T-Shirt",
        slug: "nike-dri-fit-slim-premium-cotton-tshirt",
        description:
          "Soft combed cotton blend engineered with moisture-wicking Dri-FIT technology. Tagless collar prevents chafing for maximum training or casual comfort all day long.",
        quantity: 140,
        sold: 95,
        price: 35,
        priceAfterDiscount: 28,
        colors: ["Black", "White", "Heather Gray"],
        imageCover: "sv-nike-tshirt.jpg",
        images: ["sv-nike-tshirt.jpg"],
        categorySlug: "men-clothes",
        subCategorySlug: "men-tshirts-tops",
        brandSlug: "nike",
        ratingsAverage: 0,
        ratingsQuantity: 0,
        variants: [
          { sku: "NK-TEE-BLK-M", color: "Black", size: "M", price: 28, quantity: 40 },
          { sku: "NK-TEE-BLK-L", color: "Black", size: "L", price: 28, quantity: 50 },
          { sku: "NK-TEE-WHT-L", color: "White", size: "L", price: 28, quantity: 30 },
          { sku: "NK-TEE-GRY-XL", color: "Heather Gray", size: "XL", price: 30, quantity: 20 },
        ],
      },
      {
        title: "Nike Storm-FIT All-Weather Windproof Puffer Jacket",
        slug: "nike-storm-fit-windproof-puffer-jacket",
        description:
          "Heavyweight weather protection equipped with Storm-FIT windproof and water-resistant shell. Features detachable hood, fleece-lined hand pockets, and ribbed storm cuffs.",
        quantity: 4,
        sold: 29,
        price: 165,
        priceAfterDiscount: 139,
        colors: ["Army Green", "Midnight Navy", "Black"],
        imageCover: "sv-nike-puffer-jacket.jpg",
        images: ["sv-nike-puffer-jacket.jpg"],
        categorySlug: "men-clothes",
        subCategorySlug: "men-jackets-outerwear",
        brandSlug: "nike",
        ratingsAverage: 0,
        ratingsQuantity: 0,
        variants: [
          { sku: "NK-JKT-GRN-M", color: "Army Green", size: "M", price: 139, quantity: 2 },
          { sku: "NK-JKT-BLK-L", color: "Black", size: "L", price: 139, quantity: 2 },
        ],
      },
      {
        title: "Tiffany 18K Solid Gold Petite Micropave Diamond Ring",
        slug: "tiffany-18k-solid-gold-micropave-diamond-ring",
        description:
          "Handcrafted in certified 18-karat solid yellow gold with delicate micropave conflict-free natural diamonds. Designed for timeless bridal elegance or luxury layering.",
        quantity: 3,
        sold: 14,
        price: 1850,
        priceAfterDiscount: 1690,
        colors: ["Yellow Gold", "Rose Gold", "Platinum White"],
        imageCover: "sv-tiffany-diamond-ring.jpg",
        images: ["sv-tiffany-diamond-ring.jpg"],
        categorySlug: "jewelry",
        subCategorySlug: "fine-rings-diamonds",
        brandSlug: "tiffany-co",
        ratingsAverage: 0,
        ratingsQuantity: 0,
      },
      {
        title: "Razer BlackWidow V4 Pro Mechanical RGB Gaming Keyboard",
        slug: "razer-blackwidow-v4-pro-keyboard",
        description:
          "Full-blown battlestation keyboard featuring Razer Green mechanical switches, magnetic plush wrist rest, dedicated macro keys, and Chroma RGB underglow lighting.",
        quantity: 55,
        sold: 38,
        price: 229,
        priceAfterDiscount: 199,
        colors: ["Classic Black"],
        imageCover: "sv-razer-keyboard.jpg",
        images: ["sv-razer-keyboard.jpg"],
        categorySlug: "gaming",
        subCategorySlug: "gaming-gear-peripherals",
        brandSlug: "razer",
        ratingsAverage: 0,
        ratingsQuantity: 0,
      },
    ];

    const seededProducts = [];
    for (const p of productCatalog) {
      const cat = categoryMap[p.categorySlug];
      const sub = subCategoryMap[p.subCategorySlug];
      const brand = brandMap[p.brandSlug];

      const product = await prisma.product.create({
        data: {
          tenantId: tid,
          title: p.title,
          slug: p.slug,
          description: p.description,
          quantity: p.quantity,
          sold: p.sold,
          price: p.price,
          priceAfterDiscount: p.priceAfterDiscount,
          colors: p.colors,
          imageCover: p.imageCover,
          images: p.images,
          categoryId: cat ? cat.id : null,
          subCategoryId: sub ? sub.id : null,
          brandId: brand ? brand.id : null,
          ratingsAverage: p.ratingsAverage,
          ratingsQuantity: p.ratingsQuantity,
          variants: p.variants
            ? {
                create: p.variants.map((v) => ({ ...v, tenantId: tid })),
              }
            : undefined,
        },
      });
      seededProducts.push(product);
    }

    // 5b. Isolated Catalog for Tenant 2 (TechVault Studio)
    const tid2 = secondTenant.id;
    const tvCat = await prisma.category.create({
      data: { tenantId: tid2, name: "Studio Docks & Audio", slug: "studio-docks", image: "sv-cat-electronics.jpg" },
    });
    const tvBrand = await prisma.brand.create({
      data: { tenantId: tid2, name: "TechVault Labs", slug: "techvault-labs", image: "sv-brand-apple.svg" },
    });
    await prisma.product.create({
      data: {
        tenantId: tid2,
        title: "TechVault Quantum Thunderbolt 5 Dock",
        slug: "techvault-quantum-thunderbolt-5-dock",
        description: "Exclusive isolated Tenant 2 hardware product — 140W PD, dual 8K output, 10GbE.",
        quantity: 25,
        sold: 5,
        price: 349,
        priceAfterDiscount: 299,
        colors: ["Anodized Slate"],
        imageCover: "sv-wd-2tb-drive.jpg",
        images: ["sv-wd-2tb-drive.jpg"],
        categoryId: tvCat.id,
        brandId: tvBrand.id,
        ratingsAverage: 4.9,
        ratingsQuantity: 1,
      },
    });
    await prisma.coupon.create({
      data: {
        tenantId: tid2,
        name: "VAULT15",
        expire: new Date(now + 90 * dayMs),
        discount: 15,
        discountType: "percentage",
        maxUses: 100,
        perUserLimit: 2,
        minOrderAmount: 50,
        isActive: true,
      },
    });

    console.log(`${seededProducts.length} ShopVerse products + TechVault tenant catalog seeded!`.green);

    // 6. Seed Historical Orders (Tenant 1, including a B2B Org order)
    const sampleOrder1 = await prisma.order.create({
      data: {
        tenantId: tid,
        orderNumber: "SV-2026-1001",
        userId: standardUser.id,
        organizationId: acmeOrg.id,
        poNumber: "PO-ACME-2026-001",
        approvalStatus: "approved",
        approvedById: adminUser.id,
        approvedAt: new Date(now - 10 * dayMs),
        customerName: standardUser.name,
        customerEmail: standardUser.email,
        shippingDetails: "14 Nile Corniche, Zamalek",
        shippingPhone: "01012345678",
        shippingCity: "Cairo",
        shippingPostalCode: "11211",
        taxPrice: 0,
        shippingPrice: 0,
        discountAmount: 0,
        totalOrderPrice: 1099,
        totalOrderCents: 109900,
        currency: "USD",
        paymentMethodType: "card",
        status: "delivered",
        isPaid: true,
        paidAt: new Date(now - 10 * dayMs),
        isDelivered: true,
        deliveredAt: new Date(now - 7 * dayMs),
        carrier: "DHL Express",
        trackingNumber: "DHL-88492011",
        createdAt: new Date(now - 10 * dayMs),
        orderItems: {
          create: [
            {
              tenantId: tid,
              productId: seededProducts[0].id,
              productTitle: seededProducts[0].title,
              productImage: seededProducts[0].imageCover,
              quantity: 1,
              color: "Midnight",
              storage: "256GB",
              price: 1099,
            },
          ],
        },
      },
    });

    await prisma.order.create({
      data: {
        tenantId: tid,
        orderNumber: "SV-2026-1002",
        userId: standardUser.id,
        customerName: standardUser.name,
        customerEmail: standardUser.email,
        shippingDetails: "14 Nile Corniche, Zamalek",
        shippingPhone: "01012345678",
        shippingCity: "Cairo",
        shippingPostalCode: "11211",
        taxPrice: 0,
        shippingPrice: 0,
        discountAmount: 35,
        totalOrderPrice: 314,
        totalOrderCents: 31400,
        currency: "USD",
        paymentMethodType: "cash",
        status: "shipped",
        isPaid: false,
        isDelivered: false,
        carrier: "Aramex",
        trackingNumber: "ARX-55019283",
        createdAt: new Date(now - 3 * dayMs),
        orderItems: {
          create: [
            {
              tenantId: tid,
              productId: seededProducts[3].id,
              productTitle: seededProducts[3].title,
              productImage: seededProducts[3].imageCover,
              quantity: 1,
              color: "Black",
              price: 349,
            },
          ],
        },
      },
    });

    // 7. Seed Sample Reviews (Tenant 1)
    if (seededProducts.length > 0) {
      await prisma.review.create({
        data: {
          tenantId: tid,
          title: "Outstanding performance and build quality!",
          ratings: 5.0,
          isVerifiedPurchase: true,
          userId: standardUser.id,
          productId: seededProducts[0].id,
        },
      });

      await prisma.review.create({
        data: {
          tenantId: tid,
          title: "Very fast shipping, authentic product and great price.",
          ratings: 5.0,
          isVerifiedPurchase: false,
          userId: adminUser.id,
          productId: seededProducts[1].id,
        },
      });
    }

    // 8. Coupons (Tenant 1)
    await prisma.coupon.createMany({
      data: [
        {
          tenantId: tid,
          name: "DISCOUNT10",
          expire: new Date(now + 60 * dayMs),
          discount: 10,
          discountType: "percentage",
          maxUses: 500,
          perUserLimit: 5,
          minOrderAmount: 20,
          isActive: true,
        },
        {
          tenantId: tid,
          name: "WELCOME20",
          expire: new Date(now + 90 * dayMs),
          discount: 20,
          discountType: "percentage",
          maxUses: 200,
          perUserLimit: 2,
          minOrderAmount: 50,
          maxDiscountAmount: 200,
          isActive: true,
        },
        {
          tenantId: tid,
          name: "FLAT25",
          expire: new Date(now + 120 * dayMs),
          discount: 25,
          discountType: "fixed",
          maxUses: 100,
          perUserLimit: 1,
          minOrderAmount: 100,
          isActive: true,
        },
      ],
      skipDuplicates: true,
    });

    // 9. Persistent Welcome Notifications (Tenant 1)
    await prisma.notification.createMany({
      data: [
        {
          tenantId: tid,
          userId: standardUser.id,
          type: "order_delivered",
          title: "Order Delivered",
          message: `Your order ${sampleOrder1.orderNumber} has been delivered via DHL Express.`,
          link: `/orders/${sampleOrder1.id}`,
          isRead: false,
        },
        {
          tenantId: tid,
          userId: adminUser.id,
          type: "low_stock",
          title: "Low Stock Alert",
          message: "2 products are running low on stock (<= 5 units).",
          link: "/dashboard/products",
          isRead: false,
        },
      ],
    });

    console.log("Full Multi-Tenant SaaS database seed completed!".green.bold);
    if (process.argv[2] === "-i") {
      await prisma.$disconnect();
      process.exit(0);
    }
  } catch (error) {
    console.error("Error seeding data:".red, error);
    if (process.argv[2] === "-i") {
      process.exit(1);
    }
    throw error;
  }
};

if (process.argv[2] === "-i") {
  insertData();
} else if (process.argv[2] === "-d") {
  destroyData();
} else if (process.argv[2] === "-r") {
  destroyData().then(() => insertData()).then(() => prisma.$disconnect());
}

module.exports = { insertData, destroyData };
