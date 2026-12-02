"""
PayFair — Wolfram Cloud APIFunction Integration Test
Tests the Wolfram Language Cloud endpoint for job salary queries and candidate discovery
"""

import requests
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'backend'))

from config import WOLFRAM_CLOUD_API_URL
try:
    from config import WOLFRAM_CLOUD_API_KEY
except ImportError:
    WOLFRAM_CLOUD_API_KEY = None


def test_wolfram_cloud_endpoint():
    """Test direct connection to Wolfram Cloud APIFunction"""
    
    print("=" * 70)
    print("PayFair — Wolfram Cloud APIFunction Integration Test")
    print("=" * 70)
    
    if not WOLFRAM_CLOUD_API_URL:
        print("\n✗ WOLFRAM_CLOUD_API_URL not set in .env")
        print("  Set it to the CloudDeploy result URL from your Wolfram notebook")
        return False
    
    print(f"\n✓ Using endpoint: {WOLFRAM_CLOUD_API_URL}")
    
    # Test cases: (job_title, expected_response_type)
    test_cases = [
        ("Software Engineer", "salary"),           # Should exist in Wolfram
        ("Data Scientist", "salary"),              # Should exist in Wolfram
        ("Quantum Engineer", "salary_or_candidates"),  # May or may not exist
        ("Nonexistent Job XYZ", "candidates"),    # Will return candidates
    ]
    
    passed = 0
    failed = 0
    
    for job_title, expected_type in test_cases:
        print(f"\n{'-' * 70}")
        print(f"Test: {job_title}")
        print('-' * 70)
        
        try:
            # Prepare request
            params = {
                "job": job_title,
                "location": "United States"
            }
            
            headers = {}
            if WOLFRAM_CLOUD_API_KEY:
                headers["Authorization"] = f"Bearer {WOLFRAM_CLOUD_API_KEY}"
            
            # Try POST (most Wolfram APIFunction endpoints accept POST with JSON body)
            try:
                response = requests.post(
                    WOLFRAM_CLOUD_API_URL,
                    json=params,
                    headers=headers,
                    timeout=5.0
                )
            except Exception:
                # Fallback to GET with URL parameters
                response = requests.get(
                    WOLFRAM_CLOUD_API_URL,
                    params=params,
                    headers=headers,
                    timeout=5.0
                )
            
            print(f"Status: {response.status_code}")
            
            if response.status_code == 200:
                try:
                    result = response.json()
                    print(f"Response: {json.dumps(result, indent=2)}")
                    
                    # Validate response structure
                    if "salary" in result:
                        print(f"✓ Salary found: ${result['salary']:,.0f}")
                        if expected_type in ["salary", "salary_or_candidates"]:
                            passed += 1
                            print("✓ PASS")
                        else:
                            failed += 1
                            print("⚠ Expected candidates but got salary")
                    elif "candidates" in result and isinstance(result['candidates'], list):
                        print(f"✓ Candidates found: {len(result['candidates'])} matches")
                        if len(result['candidates']) > 0:
                            print(f"  Examples: {result['candidates'][:3]}")
                        if expected_type in ["candidates", "salary_or_candidates"]:
                            passed += 1
                            print("✓ PASS")
                        else:
                            failed += 1
                            print("⚠ Expected salary but got candidates")
                    elif "error" in result:
                        print(f"⚠ Error from endpoint: {result['error']}")
                        failed += 1
                    else:
                        print(f"✗ Unexpected response format")
                        failed += 1
                except json.JSONDecodeError:
                    print(f"✗ Response is not valid JSON: {response.text[:200]}")
                    failed += 1
            else:
                print(f"✗ Server returned status {response.status_code}")
                print(f"Response: {response.text[:200]}")
                failed += 1
                
        except requests.exceptions.Timeout:
            print("✗ Request timed out (5s)")
            failed += 1
        except requests.exceptions.ConnectionError:
            print("✗ Connection failed — verify URL is correct and endpoint is active")
            failed += 1
        except Exception as e:
            print(f"✗ Error: {e}")
            failed += 1
    
    # Summary
    print(f"\n\n{'=' * 70}")
    print("TEST SUMMARY")
    print('=' * 70)
    print(f"Passed: {passed}/{len(test_cases)}")
    print(f"Failed: {failed}/{len(test_cases)}")
    
    if failed == 0:
        print("\n✅ All tests passed! Wolfram Cloud is ready for PayFair.")
    else:
        print("\n⚠️  Some tests failed. Check:")
        print("  1. WOLFRAM_CLOUD_API_URL is correct and the endpoint is deployed")
        print("  2. WOLFRAM_CLOUD_API_KEY is set if the endpoint requires auth")
        print("  3. The Wolfram Cloud APIFunction is running and accessible")
    
    print('=' * 70)
    
    return failed == 0


def test_payfair_analyzer_with_wolfram():
    """Test the PayFairAnalyzer.analyze_pay_gap using Wolfram Cloud"""
    
    print("\n\n" + "=" * 70)
    print("PayFair Analyzer — Wolfram Cloud Integration Test")
    print("=" * 70)
    
    if not WOLFRAM_CLOUD_API_URL:
        print("\n✗ WOLFRAM_CLOUD_API_URL not set, skipping analyzer test")
        return True
    
    try:
        from payfair_analyzer import PayFairAnalyzer
        
        analyzer = PayFairAnalyzer()
        
        test_jobs = [
            ("Software Engineer", 5, "United States"),
            ("Data Scientist", 3, "California"),
        ]
        
        for job, years, location in test_jobs:
            print(f"\n{'-' * 70}")
            print(f"Job: {job} | Experience: {years} years | Location: {location}")
            print('-' * 70)
            
            result = analyzer.analyze_pay_gap(job, years_experience=years, location=location)
            
            if result.get('success'):
                print(f"✓ Analysis successful")
                print(f"  Data source: {result.get('data_source')}")
                print(f"  Wolfram used: {result.get('used_wolfram')}")
                print(f"  Female salary: {result.get('female_salary_formatted')}")
                print(f"  Male salary: {result.get('male_salary_formatted')}")
                print(f"  Gap: {result.get('gap_dollars_formatted')} ({result.get('gap_percent')}%)")
            else:
                print(f"✗ Analysis failed: {result.get('error')}")
    
    except Exception as e:
        print(f"✗ Error during analyzer test: {e}")
        return False
    
    return True


if __name__ == '__main__':
    # Run tests
    endpoint_ok = test_wolfram_cloud_endpoint()
    analyzer_ok = test_payfair_analyzer_with_wolfram()
    
    if endpoint_ok and analyzer_ok:
        print("\n\n✅ PayFair Wolfram Cloud integration is ready!")
        print("\nNext steps:")
        print("  1. Start the backend: cd backend && python3 app.py")
        print("  2. Start the frontend: cd frontend && npm start")
        print("  3. Try an analysis — the UI will show 'Wolfram used: True' if successful")
        sys.exit(0)
    else:
        print("\n\n⚠️  Integration test failed. Review errors above.")
        sys.exit(1)
