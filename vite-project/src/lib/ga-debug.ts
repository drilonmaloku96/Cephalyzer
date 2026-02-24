// Google Analytics Debug Helper
export const verifyGoogleAnalytics = () => {
  console.group('🔍 Google Analytics Verification');

  // Check if gtag is loaded
  if (typeof window.gtag === 'function') {
    console.log('✅ gtag function is loaded');
  } else {
    console.error('❌ gtag function NOT found');
  }

  // Check dataLayer
  if (window.dataLayer && Array.isArray(window.dataLayer)) {
    console.log('✅ dataLayer exists with', window.dataLayer.length, 'items');
    console.log('Last 5 dataLayer entries:', window.dataLayer.slice(-5));
  } else {
    console.error('❌ dataLayer NOT found or not an array');
  }

  // Check for GA cookies
  const gaCookies = document.cookie.split(';').filter(c => c.includes('_ga'));
  if (gaCookies.length > 0) {
    console.log('✅ GA cookies found:', gaCookies.map(c => c.trim()));
  } else {
    console.warn('⚠️ No GA cookies found (might be blocked)');
  }

  // Send a test event
  if (typeof window.gtag === 'function') {
    window.gtag('event', 'debug_test', {
      event_category: 'debug',
      event_label: 'verification_test',
      value: Date.now()
    });
    console.log('📤 Test event sent: debug_test');
  }

  // Check network requests
  console.log('📡 To verify network requests:');
  console.log('1. Open Network tab in DevTools');
  console.log('2. Filter by "collect" or "google-analytics"');
  console.log('3. You should see requests to: https://www.google-analytics.com/g/collect');

  console.groupEnd();
};

// Auto-run verification after 2 seconds
if (typeof window !== 'undefined') {
  setTimeout(() => {
    verifyGoogleAnalytics();
  }, 2000);
}