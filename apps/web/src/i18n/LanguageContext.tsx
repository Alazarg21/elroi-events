import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import { useAuth } from '../auth/AuthContext'

export type Language = 'EN' | 'AM' | 'TI'

const LANGUAGE_KEY = 'elroi_language'

const translations = {
  EN: {
    discover: 'Discover',
    categories: 'Categories',
    aboutUs: 'About us',
    myTickets: 'My Tickets',
    myOrders: 'My Orders',
    myEvents: 'My Events',
    ticketScanner: 'Ticket Scanner',
    bankAccounts: 'Bank Accounts',
    team: 'Team',
    pendingEvents: 'Pending Events',
    myProfile: 'My Profile',
    paymentReports: 'Payment reports',
    paymentReviews: 'Payment reviews',
    login: 'Log in',
    logout: 'Log out',
    language: 'Language',
    welcome: 'Welcome',
    contactUs: 'Contact Us',
    mainPhone: 'Main Phone Number',
    additionalPhoneNumbers: 'Other Contact Numbers',

    heroEyebrow: 'Make every moment count',
    heroTitleFirst: 'Find your next',
    heroTitleSecond: 'unforgettable',
    heroDescription: 'Discover concerts, gatherings, conferences and experiences worth remembering. Your next great moment starts here.',
    searchPlaceholder: 'Search events',
    searchEvents: 'Search events',
    verifiedOrganizers: 'Discover verified organizers',
    digitalTickets: 'Digital tickets',
    experiencesTogether: 'Experiences that bring us together',

    exploreInterests: 'EXPLORE YOUR INTERESTS',
    findEventType: 'Find your kind of event',
    chooseCategory: 'Choose a category to explore',
    allEvents: 'All events',
    curatedForYou: 'CURATED FOR YOU',
    resultsFor: 'Results for',
    discoverUpcoming: 'Discover upcoming events',
    findNearYou: 'Find something exciting happening near you.',
    viewAllEvents: 'View all events',

    city: 'City',
    cityPlaceholder: 'e.g. Addis Ababa',
    fromDate: 'From date',
    toDate: 'To date',
    sortBy: 'Sort by',
    upcomingFirst: 'Upcoming first',
    recentlyAdded: 'Recently added',

    loadingEvents: 'Loading events',
    eventsTakingBreak: 'Events are taking a little break',
    tryAgain: 'Try again',
    noEventsFound: 'No events found just yet',
    tryAnotherSearch: 'Try another search or choose a different category.',
    clearFilters: 'Clear filters',
    specialEvent: 'SPECIAL EVENT',
    event: 'Event',
    locationTBA: 'Location to be announced',
    viewEvent: 'View event',
    eventsFound: 'events found',
    page: 'Page',
    previous: 'Previous',
    next: 'Next',

    elroiExperience: 'THE ELROI EXPERIENCE',
    goodEvents: 'Good events. Great memories.',
    discoverBookTickets: 'Discover experiences, book your place, and keep every ticket close.',
    verifiedEvents: 'Verified events',
    easyDiscovery: 'Easy discovery',
    footerTagline: 'Find your moment. Make it memorable.',
    closeEvent: 'Close event details',
    loadingDetails: 'Loading event details...',
    availableTickets: 'Available tickets',
    soldOut: 'Sold out',
    salesNotStarted: 'Sales not started',
    salesEnded: 'Sales ended',
    available: 'available',
    minimum: 'Minimum',
    maximum: 'Maximum',
    ticketInfoUnavailable: 'Ticket information is not available yet.',
    orderTotal: 'Order total',
    chooseTicket: 'Choose at least one ticket to continue.',
    minimumTicketError: 'requires at least',
    tickets: 'ticket(s).',
    creatingReservation: 'Creating reservation...',
    continueToPayment: 'Continue to payment',
    reservationHelp: 'Selected tickets are reserved for 30 minutes when your order is created. Payment is verified manually before tickets are issued.',
    orderNumber: 'Order number',
    totalToPay: 'Total to pay',
    reservationExpires: 'Payment reservation expires',
    payAndSubmitProof: 'Pay and submit proof',
    paymentInstructions: 'Transfer the exact amount to the account below. Then enter your transaction reference and upload a screenshot or photo of the payment.',
    receivingAccount: 'Receiving account',
    transactionReference: 'Transaction reference',
    transactionPlaceholder: 'Enter the bank or payment transaction ID',
    paymentProofImage: 'Payment proof image',
    fileRequirements: 'JPG, PNG, or WEBP. Maximum 5 MB.',
    submitting: 'Submitting...',
    submitPaymentProof: 'Submit payment proof',
    paymentProofSubmitted: 'Payment proof submitted',
    ticketsAfterVerification: 'Your tickets will be issued after the payment is verified.',
    noPaymentAccount: 'No active receiving account is currently available. Your reservation remains subject to its expiry time.',
    orderReservedNoAccount: 'Your order is reserved, but no active payment account is available for this event. Please contact the event organizer.',
    chooseAccountAndProof: 'Select a payment account, enter the transaction reference, and attach your proof image.',
    proofImageOnly: 'Payment proof must be a JPG, PNG, or WEBP image.',
    proofSizeLimit: 'Payment proof must be 5 MB or smaller.',
    signInAgain: 'Please sign in again before submitting payment.',
    orderCreateFailed: 'We could not create your order. Please refresh the event and try again.',
    paymentSubmitFailed: 'Payment proof could not be submitted. Check your reservation and try again.',
    atLeastOneTicket: 'Choose at least one ticket to continue.',
    eventDetailsLoadError: 'Event details could not be loaded. Please try again.',
    upcomingEvent: 'UPCOMING EVENT',
  },

  AM: {
    discover: 'ያስሱ',
    categories: 'ምድቦች',
    aboutUs: 'ስለ እኛ',
    myTickets: 'ትኬቶቼ',
    myOrders: 'ትዕዛዞቼ',
    myEvents: 'ዝግጅቶቼ',
    ticketScanner: 'የትኬት ማረጋገጫ',
    bankAccounts: 'የባንክ ሂሳቦች',
    team: 'ቡድን',
    pendingEvents: 'በመጠባበቅ ላይ ያሉ ዝግጅቶች',
    myProfile: 'የግል መረጃዬ',
    paymentReports: 'የክፍያ ሪፖርቶች',
    paymentReviews: 'የክፍያ ማረጋገጫዎች',
    login: 'ግባ',
    logout: 'ውጣ',
    language: 'ቋንቋ',
    welcome: 'እንኳን ደህና መጡ',
    contactUs: 'ያግኙን',
    mainPhone: 'ዋና ስልክ',
    additionalPhoneNumbers: 'ተጨማሪ ስልኮች',

    heroEyebrow: 'እያንዳንዱን አፍታ ዋጋ ያለው ያድርጉ',
    heroTitleFirst: 'ቀጣዩን ያግኙ',
    heroTitleSecond: 'የማይረሳ',
    heroDescription: 'ኮንሰርቶችን፣ ስብሰባዎችን፣ ኮንፈረንሶችን እና የማይረሱ ዝግጅቶችን ያግኙ። ቀጣዩ ደስ የሚል ቆይታዎ እዚህ ይጀምራል።',
    searchPlaceholder: 'ክስተቶችን ይፈልጉ',
    searchEvents: 'ዝግጅቶችን ፈልግ',
    verifiedOrganizers: 'የተረጋገጡ አዘጋጆችን ያግኙ',
    digitalTickets: 'ዲጂታል ትኬቶች',
    experiencesTogether: 'ሰዎችን የሚያገናኙ ተሞክሮዎች',

    exploreInterests: 'የሚፈልጉትን ያስሱ',
    findEventType: 'የሚወዱትን ዝግጅት ያግኙ',
    chooseCategory: 'ለማሰስ ምድብ ይምረጡ',
    allEvents: 'ሁሉም ዝግጅቶች',
    curatedForYou: 'ለእርስዎ የተመረጡ',
    resultsFor: 'የፍለጋ ውጤቶች፦',
    discoverUpcoming: 'መጪ ዝግጅቶችን ያግኙ',
    findNearYou: 'በአቅራቢያዎ የሚካሄዱ አስደሳች ዝግጅቶችን ያግኙ።',
    viewAllEvents: 'ሁሉንም ዝግጅቶች ይመልከቱ',

    city: 'ከተማ',
    cityPlaceholder: 'ለምሳሌ፦ አዲስ አበባ',
    fromDate: 'ከቀን',
    toDate: 'እስከ ቀን',
    sortBy: 'በዚህ ደርድር',
    upcomingFirst: 'ቀጣይ ዝግጅቶች በመጀመሪያ',
    recentlyAdded: 'በቅርቡ የተጨመሩ',

    loadingEvents: 'ዝግጅቶች በመጫን ላይ',
    eventsTakingBreak: 'በአሁኑ ጊዜ ዝግጅቶች አልታዩም',
    tryAgain: 'እንደገና ይሞክሩ',
    noEventsFound: 'እስካሁን ዝግጅት አልተገኘም',
    tryAnotherSearch: 'ሌላ ፍለጋ ይሞክሩ ወይም ሌላ ምድብ ይምረጡ።',
    clearFilters: 'ማጣሪያዎችን አጽዳ',
    specialEvent: 'ልዩ ዝግጅት',
    event: 'ዝግጅት',
    locationTBA: 'ቦታው በኋላ ይገለጻል',
    viewEvent: 'ዝግጅቱን ይመልከቱ',
    eventsFound: 'ዝግጅቶች ተገኝተዋል',
    page: 'ገጽ',
    previous: 'ቀዳሚ',
    next: 'ቀጣይ',

    elroiExperience: 'የኤልሮይ ተሞክሮ',
    goodEvents: 'ጥሩ ዝግጅቶች። ድንቅ ትዝታዎች።',
    discoverBookTickets: 'ዝግጅቶችን ያግኙ፣ ቦታዎን ይያዙ፣ ትኬቶችዎንም በቀላሉ ይያዙ።',
    verifiedEvents: 'የተረጋገጡ ዝግጅቶች',
    easyDiscovery: 'ቀላል ፍለጋ',
    footerTagline: 'የራስዎን አፍታ ያግኙ። የማይረሳ ያድርጉት።',
    closeEvent: 'የዝግጅቱን ዝርዝር ዝጋ',
    loadingDetails: 'የዝግጅቱ ዝርዝር በመጫን ላይ...',
    availableTickets: 'ያሉ ትኬቶች',
    soldOut: 'ተሽጠዋል',
    salesNotStarted: 'ሽያጭ አልተጀመረም',
    salesEnded: 'ሽያጭ ተጠናቋል',
    available: 'ይገኛሉ',
    minimum: 'ዝቅተኛ',
    maximum: 'ከፍተኛ',
    ticketInfoUnavailable: 'የትኬት መረጃ ገና አልተገኘም።',
    orderTotal: 'ጠቅላላ ትዕዛዝ',
    chooseTicket: 'ለመቀጠል ቢያንስ አንድ ትኬት ይምረጡ።',
    minimumTicketError: 'ቢያንስ',
    tickets: 'ትኬት(ዎች) ያስፈልጋሉ።',
    creatingReservation: 'ቦታ በመያዝ ላይ...',
    continueToPayment: 'ወደ ክፍያ ይቀጥሉ',
    reservationHelp: 'ትዕዛዝዎ ሲፈጠር የመረጧቸው ትኬቶች ለ30 ደቂቃ ይያዛሉ። ትኬቶች ከመሰጠታቸው በፊት ክፍያው በእጅ ይረጋገጣል።',
    orderNumber: 'የትዕዛዝ ቁጥር',
    totalToPay: 'መክፈል ያለብዎት ጠቅላላ',
    reservationExpires: 'የክፍያ ቦታ ማስያዣው የሚያበቃበት ጊዜ',
    payAndSubmitProof: 'ይክፈሉና ማረጋገጫ ያስገቡ',
    paymentInstructions: 'ትክክለኛውን መጠን ከታች ወዳለው ሂሳብ ያስተላልፉ። ከዚያ የግብይት ማጣቀሻ ቁጥሩን ያስገቡና የክፍያ ስክሪንሾት ወይም ፎቶ ይጫኑ።',
    receivingAccount: 'የተቀባይ ሂሳብ',
    transactionReference: 'የግብይት ማጣቀሻ',
    transactionPlaceholder: 'የባንክ ወይም የክፍያ ግብይት መለያ ያስገቡ',
    paymentProofImage: 'የክፍያ ማረጋገጫ ምስል',
    fileRequirements: 'JPG፣ PNG ወይም WEBP። ከፍተኛው 5 MB።',
    submitting: 'በመላክ ላይ...',
    submitPaymentProof: 'የክፍያ ማረጋገጫ ይላኩ',
    paymentProofSubmitted: 'የክፍያ ማረጋገጫ ተልኳል',
    ticketsAfterVerification: 'ክፍያው ከተረጋገጠ በኋላ ትኬቶችዎ ይሰጣሉ።',
    noPaymentAccount: 'በአሁኑ ጊዜ ንቁ የተቀባይ ሂሳብ የለም። ቦታ ማስያዣዎ እስከሚያበቃበት ጊዜ ድረስ ብቻ ይቆያል።',
    orderReservedNoAccount: 'ትዕዛዝዎ ተይዟል፣ ግን ለዚህ ዝግጅት ንቁ የክፍያ ሂሳብ የለም። እባክዎ የዝግጅቱን አዘጋጅ ያነጋግሩ።',
    chooseAccountAndProof: 'የክፍያ ሂሳብ ይምረጡ፣ የግብይት ማጣቀሻ ያስገቡና የማረጋገጫ ምስሉን ያያይዙ።',
    proofImageOnly: 'የክፍያ ማረጋገጫ JPG፣ PNG ወይም WEBP ምስል መሆን አለበት።',
    proofSizeLimit: 'የክፍያ ማረጋገጫው 5 MB ወይም ከዚያ በታች መሆን አለበት።',
    signInAgain: 'ክፍያ ከማስገባትዎ በፊት እንደገና ይግቡ።',
    orderCreateFailed: 'ትዕዛዝዎን መፍጠር አልተቻለም። ዝግጅቱን አድስና እንደገና ይሞክሩ።',
    paymentSubmitFailed: 'የክፍያ ማረጋገጫውን መላክ አልተቻለም። ቦታ ማስያዣዎን ያረጋግጡና እንደገና ይሞክሩ።',
    atLeastOneTicket: 'ለመቀጠል ቢያንስ አንድ ትኬት ይምረጡ።',
    eventDetailsLoadError: 'የዝግጅቱን ዝርዝር መጫን አልተቻለም። እባክዎ እንደገና ይሞክሩ።',
    upcomingEvent: 'መጪ ዝግጅት',
  },

  TI: {
    discover: 'ዳህስሱ',
    categories: 'ምድባት',
    aboutUs: 'ብዛዕባና',
    myTickets: 'ትኬታተይ',
    myOrders: 'ትእዛዛተይ',
    myEvents: 'ፍጻመታተይ',
    ticketScanner: 'መርመራ ትኬት',
    bankAccounts: 'ሕሳባት ባንክ',
    team: 'ጉጅለ',
    pendingEvents: 'ኣብ ትጽቢት ዘለዉ ፍጻመታት',
    myProfile: 'ውልቃዊ ሓበሬታይ',
    paymentReports: 'ጸብጻባት ክፍሊት',
    paymentReviews: 'ምርግጋጽ ክፍሊት',
    login: 'እቶ',
    logout: 'ውጻእ',
    language: 'ቋንቋ',
    welcome: 'እንቋዕ ብደሓን መጻእኩም',
    contactUs: 'ርኸቡና',
    mainPhone: 'ቀንዲ ቁጽሪ ስልኪ',
    additionalPhoneNumbers: 'ተወሳኺ ቁጽርታት ስልኪ',

    heroEyebrow: 'ነፍሲ ወከፍ እዋን ትርጉም ዘለዎ ግበሩ',
    heroTitleFirst: 'ዝቕጽል ፍጻመኹም',
    heroTitleSecond: 'ዘይርሳዕ',
    heroDescription: 'ኮንሰርታት፣ ኣኼባታት፣ ኮንፈረንሳትን ዘይርሳዕ ተመኩሮታትን ድለዩ። ዝቕጽል ጽቡቕ ተመኩሮኹም ኣብዚ ይጅምር።',
    searchPlaceholder: 'ኩነታት ድለ',
    searchEvents: 'ፍጻመታት ድለዩ',
    verifiedOrganizers: 'ዝተረጋገጹ ኣዳለውቲ ድለዩ',
    digitalTickets: 'ዲጂታላዊ ትኬታት',
    experiencesTogether: 'ሰባት ዘራኽቡ ተመኩሮታት',

    exploreInterests: 'ዝደልይዎ ዳህስሱ',
    findEventType: 'ዝፈትውዎ ፍጻመ ርኸቡ',
    chooseCategory: 'ንምድህሳስ ምድብ ምረጹ',
    allEvents: 'ኩሎም ፍጻመታት',
    curatedForYou: 'ንዓኹም ዝተመርጹ',
    resultsFor: 'ውጽኢት ድለያ፦',
    discoverUpcoming: 'ዝመጽኡ ፍጻመታት ርኸቡ',
    findNearYou: 'ኣብ ከባቢኹም ዝካየዱ ዘሐጉሱ ፍጻመታት ርኸቡ።',
    viewAllEvents: 'ኩሎም ፍጻመታት ርአዩ',

    city: 'ከተማ',
    cityPlaceholder: 'ንኣብነት፦ ኣዲስ ኣበባ',
    fromDate: 'ካብ ዕለት',
    toDate: 'ክሳብ ዕለት',
    sortBy: 'ብዚ ሰርዑ',
    upcomingFirst: 'ቀጻሊ ፍጻመታት ብቐዳምነት',
    recentlyAdded: 'ብቐረባ ዝተወሰኹ',

    loadingEvents: 'ፍጻመታት ይጽዓኑ ኣለዉ',
    eventsTakingBreak: 'ሕጂ ፍጻመታት ኣይተረኽቡን',
    tryAgain: 'እንደገና ፈትኑ',
    noEventsFound: 'ገና ፍጻመ ኣይተረኽበን',
    tryAnotherSearch: 'ካልእ ድለያ ፈትኑ ወይ ካልእ ምድብ ምረጹ።',
    clearFilters: 'መጻረዪታት ኣጽርዩ',
    specialEvent: 'ፍሉይ ፍጻመ',
    event: 'ፍጻመ',
    locationTBA: 'ቦታ ድሒሩ ክግለጽ እዩ',
    viewEvent: 'ፍጻመ ርአዩ',
    eventsFound: 'ፍጻመታት ተረኺቦም',
    page: 'ገጽ',
    previous: 'ዝሓለፈ',
    next: 'ዝቕጽል',

    elroiExperience: 'ተመኩሮ ኤልሮይ',
    goodEvents: 'ጽቡቕ ፍጻመታት። ዓበይቲ ዝኽርታት።',
    discoverBookTickets: 'ፍጻመታት ድለዩ፣ ቦታኹም ሓዙ፣ ትኬታትኩም ድማ ብቐሊሉ ሓልዉ።',
    verifiedEvents: 'ዝተረጋገጹ ፍጻመታት',
    easyDiscovery: 'ቀሊል ድለያ',
    footerTagline: 'ናትኩም እዋን ርኸቡ። ዘይርሳዕ ግበርዎ።',
    closeEvent: 'ዝርዝር ፍጻመ ዕጸዉ',
    loadingDetails: 'ዝርዝር ፍጻመ ይጽዓን ኣሎ...',
    availableTickets: 'ዝርከቡ ትኬታት',
    soldOut: 'ተሸይጦም',
    salesNotStarted: 'መሸጣ ኣይተጀመረን',
    salesEnded: 'መሸጣ ተወዲኡ',
    available: 'ይርከቡ',
    minimum: 'ዝተሓተ',
    maximum: 'ዝለዓለ',
    ticketInfoUnavailable: 'ሓበሬታ ትኬት ገና ኣይተረኽበን።',
    orderTotal: 'ጠቕላላ ትእዛዝ',
    chooseTicket: 'ንምቕጻል ብውሑዱ ሓደ ትኬት ምረጹ።',
    minimumTicketError: 'ብውሑዱ',
    tickets: 'ትኬት(ታት) የድልዩ።',
    creatingReservation: 'ቦታ ይሕዝ ኣሎ...',
    continueToPayment: 'ናብ ክፍሊት ቀጽሉ',
    reservationHelp: 'ትእዛዝኩም ምስ ተፈጥረ ዝመረጽኩምዎም ትኬታት ን30 ደቓይቕ ይሕዙ። ትኬታት ቅድሚ ምውሃቦም ክፍሊት ብኢድ ይረጋገጽ።',
    orderNumber: 'ቁጽሪ ትእዛዝ',
    totalToPay: 'ክትኸፍልዎ ዘለኩም ጠቕላላ',
    reservationExpires: 'መወዳእታ ግዜ ሕዛእ ክፍሊት',
    payAndSubmitProof: 'ክፈሉን መረጋገጺ ኣቕርቡን',
    paymentInstructions: 'ትኽክለኛ መጠን ናብቲ ኣብ ታሕቲ ዘሎ ሕሳብ ኣሰጋግሩ። ድሕሪኡ መወከሲ ግብይት ኣእትዉን ስክሪንሾት ወይ ስእሊ ክፍሊት ጽዕኑን።',
    receivingAccount: 'ሕሳብ ተቐባሊ',
    transactionReference: 'መወከሲ ግብይት',
    transactionPlaceholder: 'መለለዪ ግብይት ባንክ ወይ ክፍሊት ኣእትዉ',
    paymentProofImage: 'ስእሊ መረጋገጺ ክፍሊት',
    fileRequirements: 'JPG፣ PNG ወይ WEBP። ዝለዓለ 5 MB።',
    submitting: 'ይለኣኽ ኣሎ...',
    submitPaymentProof: 'መረጋገጺ ክፍሊት ለኣኹ',
    paymentProofSubmitted: 'መረጋገጺ ክፍሊት ተላኢኹ',
    ticketsAfterVerification: 'ክፍሊት ምስ ተረጋገጸ ትኬታትኩም ክወሃቡ እዮም።',
    noPaymentAccount: 'ሕጂ ንጡፍ ሕሳብ ተቐባሊ የለን። ሕዛእኩም ክሳብ ዝውዳእ ጥራይ እዩ ዝጸንሕ።',
    orderReservedNoAccount: 'ትእዛዝኩም ተሓዚኡ ኣሎ፣ ግን ንዚ ፍጻመ ንጡፍ ሕሳብ ክፍሊት የለን። በጃኹም ኣዳላዊ ፍጻመ ርኸቡ።',
    chooseAccountAndProof: 'ሕሳብ ክፍሊት ምረጹ፣ መወከሲ ግብይት ኣእትዉን ስእሊ መረጋገጺ ኣተሓሕዙን።',
    proofImageOnly: 'መረጋገጺ ክፍሊት JPG፣ PNG ወይ WEBP ስእሊ ክኸውን ኣለዎ።',
    proofSizeLimit: 'መረጋገጺ ክፍሊት 5 MB ወይ ካብኡ ንታሕቲ ክኸውን ኣለዎ።',
    signInAgain: 'ክፍሊት ቅድሚ ምልኣኽኩም ብዳግማይ እተዉ።',
    orderCreateFailed: 'ትእዛዝኩም ክንፈጥር ኣይከኣልናን። ፍጻመ ኣሐድሱን ደጊምኩም ፈትኑን።',
    paymentSubmitFailed: 'መረጋገጺ ክፍሊት ክለኣኽ ኣይከኣለን። ሕዛእኩም ኣረጋግጹን ደጊምኩም ፈትኑን።',
    atLeastOneTicket: 'ንምቕጻል ብውሑዱ ሓደ ትኬት ምረጹ።',
    eventDetailsLoadError: 'ዝርዝር ፍጻመ ምጽዓን ኣይተኻእለን። በጃኹም እንደገና ፈትኑ።',
    upcomingEvent: 'ዝመጽእ ፍጻመ',
  },
} as const

type TranslationKey = keyof typeof translations.EN

type LanguageContextValue = {
  language: Language
  setLanguage: (language: Language) => Promise<void>
  t: (key: TranslationKey) => string
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

function getStoredLanguage(): Language {
  const stored = localStorage.getItem(LANGUAGE_KEY)

  if (stored === 'EN' || stored === 'AM' || stored === 'TI') {
    return stored
  }

  return 'EN'
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const { user, updateProfile } = useAuth()
  const [language, setLanguageState] = useState<Language>(getStoredLanguage)

  useEffect(() => {
    if (user?.language) {
      setLanguageState(user.language)
      localStorage.setItem(LANGUAGE_KEY, user.language)
    }
  }, [user?.id, user?.language])

  const setLanguage = useCallback(
    async (nextLanguage: Language) => {
      if (user) {
        await updateProfile({
          firstName: user.firstName,
          lastName: user.lastName ?? null,
          phone: user.phone ?? null,
          language: nextLanguage,
        })
      }

      setLanguageState(nextLanguage)
      localStorage.setItem(LANGUAGE_KEY, nextLanguage)
    },
    [user, updateProfile],
  )

  const t = useCallback(
    (key: TranslationKey) => translations[language][key],
    [language],
  )

  const value = useMemo(
    () => ({ language, setLanguage, t }),
    [language, setLanguage, t],
  )

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const context = useContext(LanguageContext)

  if (!context) {
    throw new Error('useLanguage must be used inside LanguageProvider')
  }

  return context
}
