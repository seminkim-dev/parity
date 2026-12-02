"""
Test Wolfram Language Cloud API
Tests NLP functionality for SpeakFair module
"""

import requests
import json
from backend.config import WOLFRAM_CLOUD_API_URL

def test_wolfram_nlp():
    """Test Wolfram Language NLP analysis"""
    
    print("=" * 60)
    print("Testing Wolfram Language Cloud API for SpeakFair")
    print("=" * 60)
    
    # Check if URL is loaded
    if not WOLFRAM_CLOUD_API_URL:
        print("✗ WOLFRAM_CLOUD_API_URL not found in .env file!")
        return False    
    print(f"\nAPI URL: {WOLFRAM_CLOUD_API_URL}")


    # Test text with bias
    test_text = "She is aggressive and bossy"
    
    print(f"\nTesting with: '{test_text}'")
    
    try:
        # Try GET method with URL parameters (most common for APIFunction)
        print("\nTrying GET request...")
        response = requests.get(
            WOLFRAM_CLOUD_API_URL,
            params={"text": test_text}
        )
        
        print(f"Status Code: {response.status_code}")
        print(f"Response: {response.text[:200]}...")  # First 200 chars
        
        if response.status_code == 200:
            result = response.json()
            
            print(f"\n✓ Wolfram Language API Connected!")
            print(f"\n📊 Results:")
            print(f"  Sentiment: {result.get('sentiment', 'N/A')}")
            print(f"  Adjectives: {result.get('adjectives', [])}")
            print(f"  Word Count: {result.get('word_count', 'N/A')}")
            print(f"  Unique Words: {result.get('unique_words', 'N/A')}")
            print(f"\n✅ Wolfram Language NLP is working!")
            return True
        else:
            print(f"\n✗ API returned status code: {response.status_code}")
            print(f"Response body: {response.text}")
            return False
            
    except Exception as e:
        print(f"\n✗ Error calling Wolfram Cloud: {e}")
        return False

if __name__ == '__main__':
    test_wolfram_nlp()