declare global {
  interface Window {
    gtag?: (...args: any[]) => void;
    dataLayer?: any[];
  }
}

const GA_MEASUREMENT_ID = 'G-49RMEYQCTH';

export const initAnalytics = () => {
  // Since GA is already loaded in index.html, just verify it's working
  if (typeof window.gtag === 'function') {
    console.log('Google Analytics already initialized with ID:', GA_MEASUREMENT_ID);

    // Send a custom event to verify tracking is working
    window.gtag('event', 'app_initialized', {
      event_category: 'app',
      event_label: 'cephalyzer_start',
      page_title: document.title,
      page_location: window.location.href,
      page_path: window.location.pathname
    });
  } else {
    console.warn('Google Analytics gtag function not found');
  }
};

export const trackEvent = (
  eventName: string,
  parameters?: Record<string, any>
) => {
  if (typeof window.gtag !== 'function') return;
  
  window.gtag('event', eventName, {
    ...parameters,
    page_path: window.location.pathname,
  });
};

export const trackImageUpload = () => {
  trackEvent('image_upload', {
    event_category: 'engagement',
    event_label: 'cephalometric_image',
  });
};

export const trackAnalysisComplete = (pointCount: number) => {
  trackEvent('analysis_complete', {
    event_category: 'engagement',
    event_label: 'cephalometric_analysis',
    value: pointCount,
  });
};

export const trackPDFExport = () => {
  trackEvent('pdf_export', {
    event_category: 'engagement',
    event_label: 'export',
  });
};

export const trackCephExport = () => {
  trackEvent('ceph_export', {
    event_category: 'engagement',
    event_label: 'export',
  });
};

export const trackTemplateUse = (templateName: string) => {
  trackEvent('template_use', {
    event_category: 'engagement',
    event_label: templateName,
  });
};

export const trackComparisonMode = () => {
  trackEvent('comparison_mode', {
    event_category: 'feature_use',
    event_label: 'comparison',
  });
};

export const trackPageView = (pageName: string) => {
  if (typeof window.gtag !== 'function') return;
  
  window.gtag('event', 'page_view', {
    page_title: pageName,
    page_path: window.location.pathname,
  });
};