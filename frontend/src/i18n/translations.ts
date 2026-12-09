export type Language = 'en' | 'ml';

const dict = {
  en: {
    brandName: 'KshetraSeva',
    brandTagline: 'Temple Spot Queue & GPS Geofencing',
    navTemples: 'Temples',
    navMyBookings: 'My Bookings',
    navOperator: 'Operator Gate',
    navAdmin: 'Admin Console',
    navDisplay: 'Live Display',
    navLogin: 'Sign In',
    navLogout: 'Sign Out',
    heroBadge: 'GPS Geofenced Virtual Darshan Queue',
    heroTitle: 'Sacred Darshan, Ordered with Grace & Precision',
    heroSubtitle:
      'Book your spot token only when physically present within the temple perimeter. Real-time queue tracking, instant QR verification, and zero remote hoarding.',
    searchPlaceholder: 'Search Kerala temples by name or district...',
    exploreTemples: 'Explore Temples',
    howItWorksTitle: 'How Spot Geofencing Works',
    step1Title: '1. Arrive at Temple Perimeter',
    step1Desc:
      'Visit the temple precincts. Your browser GPS verifies you are within the configured radius (e.g., 300m).',
    step2Title: '2. Claim Your Spot Token',
    step2Desc:
      'Server-side Haversine validation confirms eligibility and issues a unique, tamper-proof QR token.',
    step3Title: '3. Track Queue Live',
    step3Desc:
      'Watch real-time token movement on your phone or the temple courtyard display screen.',
    eligibleBadge: 'ELIGIBLE FOR SPOT BOOKING',
    notEligibleBadge: 'OUTSIDE PERMITTED RADIUS',
    detectLocation: 'Detect My GPS Location',
    recheckLocation: 'Re-verify GPS',
    proceedBooking: 'Proceed to Book Slot',
    distanceToTemple: 'Distance to Temple',
    permittedRadius: 'Permitted Radius',
    gpsAccuracy: 'GPS Accuracy',
    availableSlots: 'Available Queue Slots',
    confirmBooking: 'Confirm Spot Booking',
    demoNotice:
      'DEMO ENVIRONMENT: Temple locations & sample accounts are pre-seeded for testing. Real browser GPS is used by default, with an optional Demo GPS Tester for desktop evaluation.',
  },
  ml: {
    brandName: 'ക്ഷേത്രസേവ',
    brandTagline: 'ജി.പി.എസ് ജിയോഫെൻസിംഗ് ദർശന ക്യൂ',
    navTemples: 'ക്ഷേത്രങ്ങൾ',
    navMyBookings: 'എന്റെ ബുക്കിംഗുകൾ',
    navOperator: 'ഓപ്പറേറ്റർ ഗേറ്റ്',
    navAdmin: 'അഡ്മിൻ',
    navDisplay: 'ലൈവ് ഡിസ്പ്ലേ',
    navLogin: 'ലോഗിൻ',
    navLogout: 'ലോഗ് ഔട്ട്',
    heroBadge: 'ജി.പി.എസ് ജിയോഫെൻസ്ഡ് ദർശന ക്യൂ',
    heroTitle: 'ഭക്തിയും ക്രമവും ചേർന്ന സുഗമമായ ദർശനം',
    heroSubtitle:
      'ക്ഷേത്ര പരിസരത്ത് നേരിട്ട് എത്തുമ്പോൾ മാത്രം ക്യൂ ടോക്കൺ ബുക്ക് ചെയ്യുക. തത്സമയ ക്യൂ വിവരങ്ങളും ക്യു.ആർ പരിശോധനയും.',
    searchPlaceholder: 'ക്ഷേത്രത്തിന്റെ പേരോ ജില്ലയോ തിരയുക...',
    exploreTemples: 'ക്ഷേത്രങ്ങൾ കാണുക',
    howItWorksTitle: 'സ്പോട്ട് ബുക്കിംഗ് എങ്ങനെ പ്രവർത്തിക്കുന്നു',
    step1Title: '1. ക്ഷേത്ര പരിസരത്ത് എത്തുക',
    step1Desc:
      'ക്ഷേത്രത്തിന്റെ നിശ്ചിത ചുറ്റളവിൽ (ഉദാ. 300 മീറ്റർ) എത്തുമ്പോൾ ജി.പി.എസ് നിങ്ങളുടെ സ്ഥാനം സ്ഥിരീകരിക്കും.',
    step2Title: '2. ടോക്കൺ ബുക്ക് ചെയ്യുക',
    step2Desc:
      'സെർവർ പരിശോധനയ്ക്ക് ശേഷം നിങ്ങൾക്ക് സുരക്ഷിതമായ ക്യു.ആർ കോഡും ടോക്കൺ നമ്പറും ലഭിക്കും.',
    step3Title: '3. തത്സമയ ക്യൂ അറിയുക',
    step3Desc:
      'നിലവിൽ വിളിക്കുന്ന ടോക്കണും കാത്തിരിപ്പ് സമയവും മൊബൈലിൽ തത്സമയം കാണാം.',
    eligibleBadge: 'ബുക്കിംഗിന് യോഗ്യമാണ്',
    notEligibleBadge: 'അനുവദിച്ച പരിധിക്ക് പുറത്താണ്',
    detectLocation: 'ജി.പി.എസ് സ്ഥാനം പരിശോധിക്കുക',
    recheckLocation: 'വീണ്ടും പരിശോധിക്കുക',
    proceedBooking: 'സ്ലോട്ട് ബുക്ക് ചെയ്യുക',
    distanceToTemple: 'ക്ഷേത്രത്തിലേക്കുള്ള ദൂരം',
    permittedRadius: 'അനുവദിച്ച പരിധി',
    gpsAccuracy: 'ജി.പി.എസ് കൃത്യത',
    availableSlots: 'ലഭ്യമായ ക്യൂ സ്ലോട്ടുകൾ',
    confirmBooking: 'ബുക്കിംഗ് ഉറപ്പാക്കുക',
    demoNotice:
      'ഡെമോ പതിപ്പ്: പരീക്ഷണത്തിനായി ക്ഷേത്ര വിവരങ്ങളും അക്കൗണ്ടുകളും നൽകിയിട്ടുണ്ട്. ഡെസ്ക്ടോപ്പ് പരിശോധനയ്ക്കായി ഡെമോ ജി.പി.എസ് ടെസ്റ്ററും ലഭ്യമാണ്.',
  },
} as const;

export type TranslationKey = keyof (typeof dict)['en'];

export function translate(lang: Language, key: TranslationKey): string {
  return dict[lang][key] ?? dict.en[key];
}
