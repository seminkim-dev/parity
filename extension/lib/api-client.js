// PayFair backend client (matches Flask API at /api/payfair)
class PayFairAPI {
  constructor(baseUrl = 'http://localhost:5001/api/payfair') {
    // Normalize to avoid double slashes
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }
  
  async analyze({ jobTitle, yearsExperience, location, age, education }) {
    try {
      const response = await fetch(this.baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          job_title: jobTitle,
          years_experience: yearsExperience,
          location,
          age,
          education
        })
      });
      
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`API error ${response.status}: ${text}`);
      }
      
      return await response.json();
      
    } catch (error) {
      console.error('PayFair API error:', error);
      throw error;
    }
  }
  
  async getAvailableJobs() {
    const response = await fetch(`${this.baseUrl}/jobs`);
    if (!response.ok) throw new Error(`Jobs API error: ${response.status}`);
    return await response.json();
  }
}

// Export for use in service worker / Node tests
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PayFairAPI;
}