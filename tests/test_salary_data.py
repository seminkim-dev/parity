"""
Test that salary baseline data loads correctly
"""

import json
import os
from pathlib import Path


def test_salary_data():
    """Test salary baseline JSON loads and has correct structure"""
    
    print("=" * 60)
    print("Testing Salary Baseline Data")
    print("=" * 60)
    
    # Show current directory for debugging
    print(f"\nCurrent directory: {os.getcwd()}")
    
    # Try multiple possible paths
    possible_paths = [
        'backend/data/salary_baseline.json',
        './backend/data/salary_baseline.json',
        os.path.join('backend', 'data', 'salary_baseline.json')
    ]
    
    salary_data = None
    data_path = None
    
    # Try to load from each path
    for path in possible_paths:
        if os.path.exists(path):
            print(f"\nFound file at: {path}")
            try:
                with open(path, 'r', encoding='utf-8') as f:
                    salary_data = json.load(f)
                    data_path = path
                    break
            except json.JSONDecodeError as e:
                print(f"✗ JSON decode error: {e}")
                return False
            except Exception as e:
                print(f"✗ Error reading file: {e}")
                return False
    
    # Check if we successfully loaded data
    if not salary_data:
        print("\n✗ Could not find or load salary_baseline.json")
        print("\nTried these paths:")
        for p in possible_paths:
            exists = "EXISTS" if os.path.exists(p) else "NOT FOUND"
            print(f"  - {p} [{exists}]")
        return False
    
    # Success - file loaded
    print(f"✓ File loaded successfully from: {data_path}")
    print(f"✓ Contains {len(salary_data)} job roles")
    
    # Display sample data
    print("\n📊 Sample Data:")
    
    sample_roles = ['software_engineer', 'data_scientist', 'registered_nurse']
    
    for role_key in sample_roles:
        if role_key in salary_data:
            role = salary_data[role_key]
            print(f"\n  {role['title']}:")
            print(f"    Male median: ${role['male_median']:,}")
            print(f"    Female median: ${role['female_median']:,}")
            print(f"    Gap: {role['gap_percent']}% (${role['gap_dollars']:,})")
            print(f"    Source: {role['source']}")
        else:
            print(f"\n  ✗ {role_key} not found in data")
    
    # Verify all roles have required fields
    required_fields = [
        'title', 
        'male_median', 
        'female_median', 
        'gap_percent', 
        'gap_dollars', 
        'source', 
        'industry', 
        'sample_size',
        'experience_growth_rate'
    ]
    
    print(f"\n🔍 Verifying data structure...")
    all_valid = True
    missing_fields = []
    
    for role_key, role_data in salary_data.items():
        for field in required_fields:
            if field not in role_data:
                missing_fields.append(f"{role_key}.{field}")
                all_valid = False
    
    if all_valid:
        print("✓ All roles have complete data structure")
    else:
        print(f"✗ Missing fields found:")
        for missing in missing_fields:
            print(f"  - {missing}")
    
    # Summary
    print("\n" + "=" * 60)
    if all_valid and salary_data:
        print("✅ SALARY BASELINE DATA IS READY!")
        print("=" * 60)
        print(f"\nSummary:")
        print(f"  • {len(salary_data)} job roles loaded")
        print(f"  • All required fields present")
        print(f"  • Data source verified")
        print(f"\n🚀 PayFair backend can now use this data!")
        return True
    else:
        print("❌ TESTS FAILED")
        print("=" * 60)
        return False


if __name__ == '__main__':
    success = test_salary_data()
    exit(0 if success else 1)