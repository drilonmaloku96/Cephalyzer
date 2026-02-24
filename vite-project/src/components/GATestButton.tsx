import { Button } from '@/components/ui/button'

export function GATestButton() {
  const sendTestEvent = () => {
    if (typeof window.gtag === 'function') {
      const timestamp = new Date().toISOString();
      window.gtag('event', 'manual_test_click', {
        event_category: 'test',
        event_label: 'button_click',
        custom_timestamp: timestamp,
        value: Math.floor(Math.random() * 100)
      });

      console.log(`✅ GA Test Event Sent at ${timestamp}`);
      alert(`GA Test Event Sent!\n\nCheck:\n1. Network tab for 'collect' requests\n2. GA Realtime reports\n3. Console for confirmation`);
    } else {
      console.error('❌ gtag not available');
      alert('GA not loaded properly');
    }
  };

  return (
    <Button
      onClick={sendTestEvent}
      className="fixed bottom-4 right-4 z-50 bg-green-600 hover:bg-green-700 text-white"
      size="sm"
    >
      Test GA Tracking
    </Button>
  );
}