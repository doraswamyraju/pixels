// test-website-api-v2.js - Improved debug script
// Place this file in your backend directory and run with: node test-website-api-v2.js

import User from './models/User.js';
import connectDB from './config/db.js';
import dotenv from 'dotenv';

dotenv.config();

const testWebsiteAPI = async () => {
  try {
    console.log('🔗 Connecting to database...');
    await connectDB();
    console.log('✅ Database connected');

    // Test 1: Check all users in database
    console.log('\n📊 STEP 1: Checking all users in database...');
    const allUsers = await User.find({}).select('companyName fullName email websiteDesigns -_id');
    console.log(`Found ${allUsers.length} users:`);

    allUsers.forEach((user, index) => {
      console.log(`${index + 1}. Company: "${user.companyName || 'NOT SET'}" | Name: "${user.fullName}"`);
      if (user.websiteDesigns) {
        const activeDesigns = Object.entries(user.websiteDesigns).filter(([key, design]) => design && design.isActive);
        console.log(`   Active websites: ${activeDesigns.length > 0 ? activeDesigns.map(([key]) => key).join(', ') : 'None'}`);
      } else {
        console.log(`   Website designs: None`);
      }
    });

    // Test 2: Try specific search patterns for BOTH companyName AND fullName
    console.log('\n🔍 STEP 2: Testing search patterns for "doraswamy-raju-meesala" (BOTH companyName AND fullName)...');
    const searchPatterns = [
      'doraswamy-raju-meesala',
      'doraswamy raju meesala',
      'Doraswamy Raju Meesala',
      'DORASWAMY RAJU MEESALA'
    ];

    for (const pattern of searchPatterns) {
      console.log(`\nTesting pattern: "${pattern}"`);

      // Search in BOTH companyName AND fullName
      const users = await User.find({
        $or: [
          { companyName: { $regex: new RegExp(pattern, 'i') } },
          { fullName: { $regex: new RegExp(pattern, 'i') } }
        ]
      }).select('companyName fullName websiteDesigns');

      console.log(`  Found ${users.length} users`);
      users.forEach(user => {
        console.log(`    - Company: "${user.companyName || 'NOT SET'}" | Name: "${user.fullName}"`);
        if (user.websiteDesigns) {
          const activeDesigns = Object.entries(user.websiteDesigns).filter(([key, design]) => design && design.isActive);
          console.log(`      Active websites: ${activeDesigns.length > 0 ? activeDesigns.map(([key]) => key).join(', ') : 'None'}`);
        }
      });
    }

    // Test 3: Check for users with any active websites
    console.log('\n🌐 STEP 3: Users with active websites...');
    const usersWithActiveWebsites = await User.find({}).select('companyName fullName websiteDesigns');

    const activeWebsiteUsers = usersWithActiveWebsites.filter(user => {
      if (!user.websiteDesigns) return false;
      return Object.values(user.websiteDesigns).some(design => design && design.isActive);
    });

    console.log(`Found ${activeWebsiteUsers.length} users with active websites:`);
    activeWebsiteUsers.forEach(user => {
      console.log(`  - Company: "${user.companyName || 'NOT SET'}" | Name: "${user.fullName}"`);
      const activeDesigns = Object.entries(user.websiteDesigns).filter(([key, design]) => design && design.isActive);
      console.log(`    Active designs: ${activeDesigns.map(([key]) => key).join(', ')}`);
    });

    // Test 4: Simulate the FIXED API call
    console.log('\n🧪 STEP 4: Simulating FIXED API call for "doraswamy-raju-meesala"...');
    const identifier = 'doraswamy-raju-meesala';

    const searchPatternsAPI = [
      identifier,
      identifier.replace(/-/g, ' '),
      identifier.replace(/_/g, ' '),
      decodeURIComponent(identifier.replace(/-/g, ' ')),
      decodeURIComponent(identifier.replace(/_/g, ' '))
    ];

    console.log('Search patterns for API:', searchPatternsAPI);

    let foundUser = null;
    for (const pattern of searchPatternsAPI) {
      const user = await User.findOne({
        $or: [
          { companyName: { $regex: new RegExp(pattern, 'i') } },
          { fullName: { $regex: new RegExp(pattern, 'i') } }
        ]
      }).select('-password');

      if (user) {
        foundUser = user;
        console.log(`✅ Found user with pattern "${pattern}"`);
        console.log(`   Company: ${user.companyName || 'NOT SET'}`);
        console.log(`   Name: ${user.fullName}`);
        break;
      } else {
        console.log(`❌ No user found with pattern: "${pattern}"`);
      }
    }

    if (foundUser) {
      console.log('\n👤 Found User Details:');
      console.log(`  Company: ${foundUser.companyName || 'NOT SET'}`);
      console.log(`  Full Name: ${foundUser.fullName}`);
      console.log(`  Email: ${foundUser.email}`);

      if (foundUser.websiteDesigns) {
        console.log('\n🌐 Website Designs:');
        Object.entries(foundUser.websiteDesigns).forEach(([key, design]) => {
          console.log(`  ${key}: ${design ? (design.isActive ? 'ACTIVE' : 'inactive') : 'undefined'}`);
        });

        const hasActiveWebsite = Object.values(foundUser.websiteDesigns).some(design => design && design.isActive);
        console.log(`  Has active website: ${hasActiveWebsite ? 'YES' : 'NO'}`);

        if (hasActiveWebsite) {
          const activeDesign = Object.entries(foundUser.websiteDesigns).find(([key, design]) => design && design.isActive);
          console.log(`  Active design: ${activeDesign[0]}`);
          console.log(`  Theme: ${activeDesign[1].theme || 'default'}`);
          console.log('\n✅ This user should now work with the fixed API!');
        }
      } else {
        console.log('  No website designs found');
      }
    } else {
      console.log('\n❌ No user found with any search pattern');
      console.log('\n💡 Suggestions:');
      console.log('1. Check if the user exists in the database');
      console.log('2. Verify the company name or full name spelling');
      console.log('3. Make sure the user has an active website design');
      console.log('4. Check if websiteDesigns field is properly set');
    }

    // Test 5: Specific test for the user we found
    if (foundUser) {
      console.log('\n🎯 STEP 5: Testing URL generation for found user...');
      const displayName = foundUser.companyName || foundUser.fullName;
      const urlName = displayName.toLowerCase().replace(/\s+/g, '-');
      console.log(`  Display name: ${displayName}`);
      console.log(`  URL should be: https://pixels.sriddha.com/${urlName}.com`);
      console.log(`  Current test URL: https://pixels.sriddha.com/doraswamy-raju-meesala.com`);

      if (urlName === 'doraswamy-raju-meesala') {
        console.log('  ✅ URL matches! The website should work now.');
      } else {
        console.log(`  ⚠️  URL mismatch. Try: https://pixels.sriddha.com/${urlName}.com`);
      }
    }

  } catch (error) {
    console.error('❌ Error during testing:', error);
  } finally {
    process.exit(0);
  }
};

// Run the test
testWebsiteAPI();