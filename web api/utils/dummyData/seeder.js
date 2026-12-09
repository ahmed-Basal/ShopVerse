const path = require("path");
const bcrypt = require("bcryptjs");
const dotenv = require("dotenv");
require("colors");

dotenv.config({ path: path.join(__dirname, "../../.env") });
const prisma = require("../../config/prismaClient");

// ─────────────────────────────────────────────────────────────
// 1. DESTROY DATA
// ─────────────────────────────────────────────────────────────
const destroyData = async () => {
  try {
    console.log("Cleaning database tables...".yellow);

    await prisma.cartItem.deleteMany();
    await prisma.cart.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.review.deleteMany();
    await prisma.wishlistItem.deleteMany();
    await prisma.address.deleteMany();
    await prisma.apiKey.deleteMany();
    await prisma.product.deleteMany();
    await prisma.subCategory.deleteMany();
    await prisma.category.deleteMany();
    await prisma.brand.deleteMany();
    await prisma.coupon.deleteMany();
    await prisma.user.deleteMany();

    console.log("✅ All previous data wiped cleanly!".red.inverse);
    if (process.argv[2] === "-d") {
      process.exit(0);
    }
  } catch (error) {
    console.error("❌ Error destroying data:".red, error);
    if (process.argv[2] === "-d") {
      process.exit(1);
    }
    throw error;
  }
};

// ─────────────────────────────────────────────────────────────
// 2. INSERT NESTED SEED DATA
// ─────────────────────────────────────────────────────────────
const insertData = async () => {
  try {
    console.log("Starting nested database seeding (Category -> SubCategory -> Product)...".cyan.bold);

    // 1. Users
    const adminPassword = await bcrypt.hash("adminpassword123", 12);
    const managerPassword = await bcrypt.hash("managerpassword123", 12);
    const userPassword = await bcrypt.hash("userpassword123", 12);

    const adminUser = await prisma.user.create({
      data: {
        name: "Admin User",
        email: "admin@gmail.com",
        password: adminPassword,
        role: "admin",
      },
    });

    await prisma.user.create({
      data: {
        name: "Manager User",
        email: "manager@gmail.com",
        password: managerPassword,
        role: "manager",
      },
    });

    const standardUser = await prisma.user.create({
      data: {
        name: "Ahmed Saad",
        email: "ahmed@gmail.com",
        password: userPassword,
        role: "user",
      },
    });

    console.log("✅ Users seeded (Admin, Manager, User).".green);

    // 2. Categories
    const categoryDefs = [
      {
        name: "Electronics",
        slug: "electronics",
        image: "sv-cat-electronics.jpg",
      },
      {
        name: "Mobiles & Tablets",
        slug: "mobiles",
        image: "sv-cat-mobiles.jpg",
      },
      {
        name: "Laptops & Computers",
        slug: "laptops",
        image: "sv-cat-laptops.jpg",
      },
      {
        name: "Fashion & Bags",
        slug: "fashion",
        image: "sv-cat-fashion.jpg",
      },
      {
        name: "Men Clothes",
        slug: "men-clothes",
        image: "sv-cat-menswear.jpg",
      },
      {
        name: "Jewelry & Luxury",
        slug: "jewelry",
        image: "sv-cat-jewelry.jpg",
      },
      {
        name: "Gaming & Consoles",
        slug: "gaming",
        image: "sv-cat-gaming.jpg",
      },
    ];

    const categoryMap = {};
    for (const cat of categoryDefs) {
      const created = await prisma.category.create({ data: cat });
      categoryMap[cat.slug] = created;
    }
    console.log(`✅ ${categoryDefs.length} Categories seeded.`.green);

    // 3. Subcategories (Nested strictly under Categories)
    const subCategoryDefs = [
      // Under Electronics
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
      // Under Mobiles & Tablets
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
      // Under Laptops & Computers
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
      // Under Fashion & Bags
      {
        name: "Backpacks & Luggage",
        slug: "backpacks-luggage",
        description: "Durable travel backpacks, waterproof laptop bags, and luggage",
        image: "sv-sub-bags.jpg",
        categorySlug: "fashion",
      },
      // Under Men Clothes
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
      // Under Jewelry & Luxury
      {
        name: "Fine Rings & Diamonds",
        slug: "fine-rings-diamonds",
        description: "Solid 18K gold diamond rings, micropave wedding bands",
        image: "sv-sub-rings.jpg",
        categorySlug: "jewelry",
      },
      // Under Gaming & Consoles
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
    console.log(`✅ ${Object.keys(subCategoryMap).length} Subcategories nested under categories.`.green);

    // 4. Brands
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
      const created = await prisma.brand.create({ data: b });
      brandMap[b.slug] = created;
    }
    console.log(`✅ ${brandDefs.length} Brands seeded.`.green);

    // 5. Products (Each assigned to categoryId, subCategoryId, and brandId)
    const productCatalog = [
      // 1. Ultrabook / MacBook (Category: Laptops, SubCategory: Ultrabooks & MacBooks, Brand: Apple)
      {
        title: "Apple MacBook Air 13.6-Inch M2 Chip 256GB SSD",
        slug: "apple-macbook-air-13.6-inch-m2-chip",
        description: "The redesigned MacBook Air is more portable than ever and weighs just 2.7 pounds. Supercharged by the M2 chip, it offers up to 18 hours of battery life, a stunning 13.6-inch Liquid Retina display, 1080p FaceTime HD camera, and MagSafe 3 charging port.",
        quantity: 45,
        sold: 28,
        price: 49000,
        priceAfterDiscount: 46500,
        colors: ["Midnight", "Space Gray", "Silver", "Starlight"],
        imageCover: "sv-macbook-air-m2.jpg",
        images: [
          "sv-macbook-air-m2.jpg",
        ],
        categorySlug: "laptops",
        subCategorySlug: "ultrabooks-macbooks",
        brandSlug: "apple",
        ratingsAverage: 4.9,
        ratingsQuantity: 128,
      },
      // 2. Smartphone (Category: Mobiles, SubCategory: Smartphones, Brand: Apple)
      {
        title: "Apple iPhone 15 Pro Max 256GB Natural Titanium",
        slug: "apple-iphone-15-pro-max-256gb",
        description: "Forged in aerospace-grade titanium design with textured matte-glass back. Groundbreaking A17 Pro chip brings console-quality gaming. 48MP Main camera with 5x optical zoom and customizable Action Button.",
        quantity: 50,
        sold: 62,
        price: 54000,
        priceAfterDiscount: 51500,
        colors: ["Natural Titanium", "Blue Titanium", "White Titanium", "Black Titanium"],
        imageCover: "sv-iphone-15-pro-max.jpg",
        images: [
          "sv-iphone-15-pro-max.jpg",
        ],
        categorySlug: "mobiles",
        subCategorySlug: "smartphones",
        brandSlug: "apple",
        ratingsAverage: 4.9,
        ratingsQuantity: 184,
      },
      // 3. Smartphone (Category: Mobiles, SubCategory: Smartphones, Brand: Samsung)
      {
        title: "Samsung Galaxy S24 Ultra 5G AI Smartphone 512GB",
        slug: "samsung-galaxy-s24-ultra-5g-ai",
        description: "Unleash new levels of creativity and productivity with Galaxy AI. 200MP camera system with Quad Telephoto zoom, built-in S Pen, Snapdragon 8 Gen 3 processor, and Corning Gorilla Armor titanium frame.",
        quantity: 35,
        sold: 41,
        price: 47000,
        priceAfterDiscount: 43900,
        colors: ["Titanium Black", "Titanium Gray", "Titanium Violet"],
        imageCover: "sv-galaxy-s24-ultra.jpg",
        images: [
          "sv-galaxy-s24-ultra.jpg",
        ],
        categorySlug: "mobiles",
        subCategorySlug: "smartphones",
        brandSlug: "samsung",
        ratingsAverage: 4.8,
        ratingsQuantity: 142,
      },
      // 4. Audio (Category: Electronics, SubCategory: Audio & Headphones, Brand: Sony)
      {
        title: "Sony WH-1000XM5 Wireless Noise-Cancelling Headphones",
        slug: "sony-wh-1000xm5-wireless-noise-cancelling",
        description: "Two processors and eight microphones create unparalleled active noise cancellation. Crystal-clear hands-free calling with 4 beamforming mics and up to 30-hour battery life with quick charge capability.",
        quantity: 80,
        sold: 55,
        price: 16500,
        priceAfterDiscount: 14900,
        colors: ["Black", "Silver", "Midnight Blue"],
        imageCover: "sv-sony-wh1000xm5.jpg",
        images: [
          "sv-sony-wh1000xm5.jpg",
        ],
        categorySlug: "electronics",
        subCategorySlug: "audio-headphones",
        brandSlug: "sony",
        ratingsAverage: 4.7,
        ratingsQuantity: 96,
      },
      // 5. Storage (Category: Electronics, SubCategory: Storage & Drives, Brand: Western Digital)
      {
        title: "WD 2TB Elements Portable High-Speed USB 3.0 Drive",
        slug: "wd-2tb-elements-portable-usb-3.0",
        description: "Universal compatibility with USB 3.0 and USB 2.0 devices. High-capacity storage in a compact, durable lightweight design engineered for shock tolerance and long-term reliability.",
        quantity: 110,
        sold: 76,
        price: 3300,
        priceAfterDiscount: 2950,
        colors: ["Matte Black"],
        imageCover: "sv-wd-2tb-drive.jpg",
        images: [
          "sv-wd-2tb-drive.jpg",
        ],
        categorySlug: "electronics",
        subCategorySlug: "storage-drives",
        brandSlug: "western-digital",
        ratingsAverage: 4.8,
        ratingsQuantity: 115,
      },
      // 6. Backpack (Category: Fashion, SubCategory: Backpacks & Luggage, Brand: Nike)
      {
        title: "Nike Elite Pro All-Weather Travel & Laptop Backpack",
        slug: "nike-elite-pro-all-weather-backpack",
        description: "Water-resistant coating with padded breathable mesh shoulder straps. Dedicated padded compartment fits up to 16-inch laptops with side water-bottle pockets and quick-access top storage.",
        quantity: 65,
        sold: 39,
        price: 3200,
        priceAfterDiscount: 2750,
        colors: ["Navy Blue", "Stealth Black", "Olive Drab"],
        imageCover: "sv-nike-backpack.jpg",
        images: [
          "sv-nike-backpack.jpg",
        ],
        categorySlug: "fashion",
        subCategorySlug: "backpacks-luggage",
        brandSlug: "nike",
        ratingsAverage: 4.6,
        ratingsQuantity: 58,
      },
      // 7. Men T-Shirt (Category: Men Clothes, SubCategory: Men T-Shirts & Tops, Brand: Nike)
      {
        title: "Nike Dri-FIT Slim Premium Cotton Athletic T-Shirt",
        slug: "nike-dri-fit-slim-premium-cotton-tshirt",
        description: "Soft combed cotton blend engineered with moisture-wicking Dri-FIT technology. Tagless collar prevents chafing for maximum training or casual comfort all day long.",
        quantity: 140,
        sold: 95,
        price: 850,
        priceAfterDiscount: 699,
        colors: ["Black", "White", "Heather Gray"],
        imageCover: "sv-nike-tshirt.jpg",
        images: [
          "sv-nike-tshirt.jpg",
        ],
        categorySlug: "men-clothes",
        subCategorySlug: "men-tshirts-tops",
        brandSlug: "nike",
        ratingsAverage: 4.5,
        ratingsQuantity: 74,
      },
      // 8. Men Jacket (Category: Men Clothes, SubCategory: Men Jackets & Outerwear, Brand: Nike)
      {
        title: "Nike Storm-FIT All-Weather Windproof Puffer Jacket",
        slug: "nike-storm-fit-windproof-puffer-jacket",
        description: "Heavyweight weather protection equipped with Storm-FIT windproof and water-resistant shell. Features detachable hood, fleece-lined hand pockets, and ribbed storm cuffs.",
        quantity: 40,
        sold: 29,
        price: 3600,
        priceAfterDiscount: 3100,
        colors: ["Army Green", "Midnight Navy", "Black"],
        imageCover: "sv-nike-puffer-jacket.jpg",
        images: [
          "sv-nike-puffer-jacket.jpg",
        ],
        categorySlug: "men-clothes",
        subCategorySlug: "men-jackets-outerwear",
        brandSlug: "nike",
        ratingsAverage: 4.7,
        ratingsQuantity: 62,
      },
      // 9. Fine Jewelry (Category: Jewelry, SubCategory: Fine Rings & Diamonds, Brand: Tiffany & Co.)
      {
        title: "Tiffany 18K Solid Gold Petite Micropave Diamond Ring",
        slug: "tiffany-18k-solid-gold-micropave-diamond-ring",
        description: "Handcrafted in certified 18-karat solid yellow gold with delicate micropave conflict-free natural diamonds. Designed for timeless bridal elegance or luxury layering.",
        quantity: 25,
        sold: 14,
        price: 18500,
        priceAfterDiscount: 16900,
        colors: ["Yellow Gold", "Rose Gold", "Platinum White"],
        imageCover: "sv-tiffany-diamond-ring.jpg",
        images: [
          "sv-tiffany-diamond-ring.jpg",
        ],
        categorySlug: "jewelry",
        subCategorySlug: "fine-rings-diamonds",
        brandSlug: "tiffany-co",
        ratingsAverage: 5.0,
        ratingsQuantity: 49,
      },
      // 10. Gaming Gear (Category: Gaming, SubCategory: Gaming Gear & Peripherals, Brand: Razer)
      {
        title: "Razer BlackWidow V4 Pro Mechanical RGB Gaming Keyboard",
        slug: "razer-blackwidow-v4-pro-keyboard",
        description: "Full-blown battlestation keyboard featuring Razer Green mechanical switches, magnetic plush wrist rest, dedicated macro keys, and Chroma RGB underglow lighting.",
        quantity: 55,
        sold: 38,
        price: 8900,
        priceAfterDiscount: 7990,
        colors: ["Classic Black"],
        imageCover: "sv-razer-keyboard.jpg",
        images: [
          "sv-razer-keyboard.jpg",
        ],
        categorySlug: "gaming",
        subCategorySlug: "gaming-gear-peripherals",
        brandSlug: "razer",
        ratingsAverage: 4.8,
        ratingsQuantity: 88,
      },
    ];

    const seededProducts = [];
    for (const p of productCatalog) {
      const cat = categoryMap[p.categorySlug];
      const sub = subCategoryMap[p.subCategorySlug];
      const brand = brandMap[p.brandSlug];

      const product = await prisma.product.create({
        data: {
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
        },
      });
      seededProducts.push(product);
    }
    console.log(`✅ ${seededProducts.length} Products seeded with Category + SubCategory + Brand!`.green);

    // 6. Seed Sample Reviews for Products
    if (seededProducts.length > 0) {
      await prisma.review.create({
        data: {
          title: "Outstanding performance and build quality!",
          ratings: 5.0,
          userId: standardUser.id,
          productId: seededProducts[0].id,
        },
      });

      await prisma.review.create({
        data: {
          title: "Very fast shipping, authentic product and great price.",
          ratings: 5.0,
          userId: adminUser.id,
          productId: seededProducts[1].id,
        },
      });
      console.log("✅ Customer reviews seeded.".green);
    }

    // 7. Coupons
    await prisma.coupon.createMany({
      data: [
        { name: "DISCOUNT10", expire: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000), discount: 10 },
        { name: "WELCOME20", expire: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), discount: 20 },
        { name: "OCEAN30", expire: new Date(Date.now() + 120 * 24 * 60 * 60 * 1000), discount: 30 },
      ],
      skipDuplicates: true,
    });
    console.log("✅ Discount coupons seeded (DISCOUNT10, WELCOME20, OCEAN30).".green);

    console.log("\n🎉 Full database seed completed with nested hierarchy (Category -> SubCategory -> Product)!".green.bold);
    if (process.argv[2] === "-i") {
      process.exit(0);
    }
  } catch (error) {
    console.error("❌ Error seeding data:".red, error);
    if (process.argv[2] === "-i") {
      process.exit(1);
    }
    throw error;
  }
};

// ─────────────────────────────────────────────────────────────
// CLI RUNNER
// ─────────────────────────────────────────────────────────────
if (process.argv[2] === "-i") {
  insertData();
} else if (process.argv[2] === "-d") {
  destroyData();
} else if (process.argv[2] === "-r") {
  destroyData().then(() => insertData());
}

module.exports = { insertData, destroyData };
