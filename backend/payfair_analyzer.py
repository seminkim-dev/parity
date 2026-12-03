"""
PayFair Analyzer - Gender Pay Gap Analysis Module
Calculates salary inequity using Wolfram|Alpha and Wolfram Language (Cloud) with BLS baseline data
"""

import json
import wolframalpha
import requests
from pathlib import Path
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from threading import Thread
import time
import os

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent))

from config import WOLFRAM_API_KEY
from salary_utils import (
    calculate_experience_adjustment,
    calculate_lifetime_earnings_loss,
    format_currency,
    calculate_gap_percentage,
    apply_demographic_adjustment
)


class PayFairAnalyzer:
    """
    Analyzes gender pay gaps for various job roles.
    Uses Wolfram|Alpha API with fallback to BLS baseline data.
    """
    
    def __init__(self):
        """Initialize PayFair analyzer with Wolfram client and baseline data"""
        self.wolfram_client = None
        if WOLFRAM_API_KEY:
            try:
                self.wolfram_client = wolframalpha.Client(WOLFRAM_API_KEY)
            except Exception as e:
                print(f"Warning: Could not initialize Wolfram client: {e}")
        else:
            print("Warning: WOLFRAM_API_KEY not set in environment variables. Using baseline data only.")
        
        self.baseline_data = self._load_baseline_data()
        
    def _load_baseline_data(self):
        """Load salary baseline data from JSON file"""
        data_path = Path(__file__).parent / 'data' / 'salary_baseline.json'
        
        try:
            with open(data_path, 'r', encoding='utf-8') as f:
                return json.load(f)
        except FileNotFoundError:
            print(f"Warning: Could not find {data_path}")
            return {}
        except json.JSONDecodeError as e:
            print(f"Warning: Error parsing baseline data: {e}")
            return {}
    
    def _normalize_job_title(self, job_title):
        """
        Normalize job title to match baseline data keys.
        
        Args:
            job_title (str): User-provided job title
            
        Returns:
            str: Normalized key (e.g., "Software Engineer" -> "software_engineer")
        """
        return job_title.lower().strip().replace(" ", "_").replace("-", "_")
    
    def _find_best_match_job_title(self, job_title):
        """
        Find best match for job title in baseline data.
        Tries:
        1. Exact match (after normalization)
        2. Partial match (e.g., "Senior Software Engineer" -> "software_engineer")
        3. First meaningful keyword match
        
        Args:
            job_title (str): User-provided job title
            
        Returns:
            tuple: (matched_key, matched_title) or (None, None) if no match
        """
        normalized = self._normalize_job_title(job_title)
        
        # 1. Try exact match
        if normalized in self.baseline_data:
            return normalized, self.baseline_data[normalized]['title']
        
        # 2. Try removing seniority levels
        seniority_levels = ['senior_', 'junior_', 'lead_', 'principal_', 'staff_', 'entry_level_']
        for level in seniority_levels:
            if normalized.startswith(level):
                candidate = normalized[len(level):]
                if candidate in self.baseline_data:
                    return candidate, self.baseline_data[candidate]['title']
        
        # 3. Try matching on keywords (first major keyword)
        words = normalized.split('_')
        for word in words:
            # Look for jobs that contain this key word
            for db_key, db_data in self.baseline_data.items():
                if word in db_key:
                    return db_key, db_data['title']
        
        # 4. No match found
        return None, None
    
    def _estimate_salary_from_baseline(self, job_title):
        """
        Estimate salary for a job title not in baseline by finding similar jobs.
        Uses keyword matching and semantic similarity to find comparable roles.
        Handles cases where no exact keyword match exists by using national average.
        
        Args:
            job_title (str): Job title to estimate for
            
        Returns:
            dict or None: Estimated salary data if similar job found, else None
        """
        normalized = self._normalize_job_title(job_title)
        words = normalized.split('_')
        
        # Find all baseline jobs that share keywords
        similar_jobs = []
        for db_key, db_data in self.baseline_data.items():
            shared_words = sum(1 for word in words if word in db_key)
            if shared_words > 0:
                similar_jobs.append({
                    'key': db_key,
                    'title': db_data['title'],
                    'salary': db_data['male_median'],
                    'similarity': shared_words
                })
        
        # If no keyword matches, use national average salary across all roles
        if not similar_jobs:
            # Calculate average salary across database
            all_salaries = [data['male_median'] for data in self.baseline_data.values()]
            avg_salary = sum(all_salaries) / len(all_salaries) if all_salaries else 75000
            return {
                'salary': avg_salary,
                'source': f"Estimated from national average ({len(all_salaries)} roles)",
                'estimated': True,
                'confidence': 0.5  # Low confidence for broad estimate
            }
        
        # Return highest similarity match
        best_match = max(similar_jobs, key=lambda x: x['similarity'])
        return {
            'salary': best_match['salary'],
            'source': f"Estimated from similar role: {best_match['title']}",
            'estimated': True,
            'confidence': best_match['similarity'] / len(words) if len(words) > 0 else 0
        }
    
    def _query_wolfram_salary(self, job_title, location="United States"):
        """
        Query Wolfram|Alpha for salary data.
        
        Args:
            job_title (str): Job title to query
            location (str): Geographic location
            
        Returns:
            dict or None: Salary data if successful, None if failed
        """
        if not self.wolfram_client:
            return None
        
        try:
            # Construct query
            query = f"average {job_title} salary in {location}"
            
            # Query Wolfram|Alpha
            res = self.wolfram_client.query(query)
            
            # Try to extract salary from result
            result_text = next(res.results).text
            
            # Parse salary (basic parsing - could be improved)
            # Wolfram typically returns: "$XXX,XXX per year"
            if '$' in result_text:
                # Extract number
                salary_str = result_text.replace('$', '').replace(',', '').split()[0]
                try:
                    salary = float(salary_str)
                    return {
                        'salary': salary,
                        'source': 'Wolfram|Alpha',
                        'query': query
                    }
                except ValueError:
                    return None
            
            return None
            
        except StopIteration:
            # No results from Wolfram
            return None
        except Exception as e:
            print(f"Wolfram query error: {e}")
            return None
    
    def _query_wolfram_language_cloud(self, job_title, location="United States"):
        """
        Query Wolfram Language via a deployed Wolfram Cloud APIFunction.
        Calls your custom PayFair Salary API endpoint.
        
        Args:
            job_title (str): Job title to query
            location (str): Geographic location
            
        Returns:
            dict or None: Salary data if successful, None if failed
        """
        cloud_url = os.getenv('WOLFRAM_CLOUD_API_URL')
        if not cloud_url:
            return None
        
        try:
            # Prepare parameters for the APIFunction
            params = {
                "job": job_title,
                "location": location
            }
            
            # Optional Bearer token if endpoint requires auth
            headers = {}
            cloud_key = os.getenv('WOLFRAM_CLOUD_API_KEY')
            if cloud_key:
                headers["Authorization"] = f"Bearer {cloud_key}"
            
            # Try POST with form data (most Wolfram APIFunction endpoints accept this)
            response = requests.post(
                cloud_url,
                data=params,
                headers=headers,
                timeout=2.0  # 2 second timeout for cloud queries
            )
            
            if response.status_code == 200:
                try:
                    data = response.json()
                    
                    # Check for salary in response
                    if "salary" in data and isinstance(data["salary"], (int, float)):
                        return {
                            'salary': float(data['salary']),
                            'source': 'Wolfram Language Cloud',
                            'query': job_title
                        }
                    
                    # Check for candidates (job not found, but similar ones exist)
                    if "candidates" in data and isinstance(data['candidates'], list):
                        if len(data['candidates']) > 0:
                            # Return first candidate as fallback
                            return None  # Let caller handle fallback to baseline
                    
                    return None
                    
                except (ValueError, KeyError):
                    return None
            else:
                print(f"Wolfram Cloud returned status {response.status_code}")
                return None
            
        except requests.exceptions.Timeout:
            print(f"Wolfram Cloud timeout for {job_title}")
            return None
        except Exception as e:
            print(f"Wolfram Cloud query error: {type(e).__name__}: {e}")
            return None
    
    def _get_baseline_salary_data(self, job_title):
        """
        Get salary data from baseline JSON.
        
        Args:
            job_title (str): Job title
            
        Returns:
            dict or None: Baseline salary data if found
        """
        job_key = self._normalize_job_title(job_title)
        
        if job_key in self.baseline_data:
            data = self.baseline_data[job_key]
            return {
                'male_median': data['male_median'],
                'female_median': data['female_median'],
                'gap_percent': data['gap_percent'],
                'gap_dollars': data['gap_dollars'],
                'industry': data['industry'],
                'source': data['source'],
                'title': data['title']
            }
        
        return None
    
    def analyze_pay_gap(self, job_title, years_experience=0, location="United States",
                        age_group=None, education=None):
        """
        Analyze pay gap for a given job role using 4-tier data strategy:
        TIER 1: Baseline database (fastest, known jobs)
        TIER 2: Wolfram|Alpha (unlimited jobs, but slower)
        TIER 3: Estimation from similar roles (keyword-based matching)
        TIER 4: Error with suggestions
        
        Args:
            job_title (str): Job title to analyze
            years_experience (int): Years of work experience
            location (str): Geographic location
            
        Returns:
            dict: Analysis results including salary estimates and gap calculations
        """
        
        # TIER 1: Try exact match in baseline database first (fastest)
        matched_key, matched_title = self._find_best_match_job_title(job_title)
        baseline_data = None
        wolfram_data = None
        used_wolfram = False
        
        if matched_key:
            baseline_data = self._get_baseline_salary_data(matched_title)
            if baseline_data:
                male_base = baseline_data['male_median']
                female_base = baseline_data['female_median']
                gap_percent = baseline_data.get('gap_percent', 16.0)
                industry = baseline_data['industry']
                data_source = baseline_data.get('source', 'Baseline Database')
        
        # STEP 2: Try Wolfram|Alpha for jobs not in baseline (unlimited coverage)
        if not baseline_data:
            try:
                with ThreadPoolExecutor(max_workers=1) as executor:
                    future = executor.submit(self._query_wolfram_salary, job_title, location)
                    try:
                        # Allow up to 5 seconds for Wolfram response
                        wolfram_data = future.result(timeout=5.0)
                        if wolfram_data and wolfram_data.get('salary'):
                            used_wolfram = True
                    except Exception:
                        wolfram_data = None
            except Exception:
                wolfram_data = None
            
            # TIER 3: If Wolfram succeeded, use it
            if used_wolfram and wolfram_data:
                male_base = float(wolfram_data['salary'])
                gap_percent = 16.0  # Use national average gap
                industry = 'Unknown'
                data_source = wolfram_data.get('source', 'Wolfram|Alpha')
                female_base = male_base * (1.0 - (gap_percent / 100.0))
            
            # STEP 4: If Wolfram failed, stop with helpful error
            else:
                return {
                    'success': False,
                    'error': f"Job title '{job_title}' not found. Wolfram search timed out or returned no data.",
                    'suggestion': 'Try refreshing or a simpler title (e.g., "Software Engineer") and try again.',
                    'available_baseline_titles': list(self.baseline_data.keys())[:15]
                }
        
        # Adjust for experience using tiered growth model
        male_adjusted = calculate_experience_adjustment(male_base, years_experience, industry)
        female_adjusted = calculate_experience_adjustment(female_base, years_experience, industry)
        
        # Adjust the gap for age group and education (BLS 2024 ratios)
        role_gap = (male_adjusted - female_adjusted) / male_adjusted if male_adjusted > 0 else 0
        adjusted_gap, age_multiplier, education_multiplier = apply_demographic_adjustment(
            role_gap, age_group, education
        )
        female_adjusted = male_adjusted * (1 - adjusted_gap)

        # Calculate gaps
        gap_dollars = male_adjusted - female_adjusted
        gap_percent = calculate_gap_percentage(male_adjusted, female_adjusted)
        lifetime_loss = calculate_lifetime_earnings_loss(gap_dollars, years_remaining=30)
        
        # Calculate what percentage women earn per dollar men earn
        cents_per_dollar = round((female_adjusted / male_adjusted) * 100, 1) if male_adjusted > 0 else 0
        
        # Calculate additional impact metrics
        gap_per_month = gap_dollars / 12
        gap_per_paycheck = gap_dollars / 26  # Biweekly
        
        # Retirement impact (6% contribution, 7% annual return, 30 years)
        male_401k_annual = male_adjusted * 0.06
        female_401k_annual = female_adjusted * 0.06
        retirement_gap_annual = male_401k_annual - female_401k_annual
        
        # Compound interest formula: FV = P * [((1 + r)^n - 1) / r]
        years = 30
        return_rate = 0.07
        compound_factor = (((1 + return_rate) ** years - 1) / return_rate)
        
        male_401k_total = male_401k_annual * compound_factor
        female_401k_total = female_401k_annual * compound_factor
        retirement_loss = male_401k_total - female_401k_total
        
        # Years behind calculation
        years_behind = lifetime_loss / female_adjusted if female_adjusted > 0 else 0
        
        # Negotiation metrics
        negotiation_increase_percent = (gap_dollars / female_adjusted) * 100 if female_adjusted > 0 else 0
        
        # Industry comparison (from baseline data or national average)
        if baseline_data:
            industry_avg_gap = baseline_data.get('gap_percent', gap_percent)
        else:
            industry_avg_gap = 16.0  # National average
        national_avg_gap = 16.0  # 2024 US national average
        gap_vs_industry = gap_percent - industry_avg_gap
        gap_vs_national = gap_percent - national_avg_gap
        national_avg_gap = 16.0  # 2024 US national average
        gap_vs_industry = gap_percent - industry_avg_gap
        gap_vs_national = gap_percent - national_avg_gap
        
        # Build result dictionary
        result = {
            'success': True,
            'job_title': baseline_data['title'] if baseline_data else job_title,
            'location': location,
            'years_experience': years_experience,
            'industry': industry,
            
            # Primary salary estimates
            'female_salary': round(female_adjusted, 2),
            'male_salary': round(male_adjusted, 2),
            
            # Gap analysis
            'gap_dollars': round(gap_dollars, 2),
            'gap_percent': gap_percent,
            'cents_per_dollar': round((female_adjusted / male_adjusted) if male_adjusted > 0 else 0, 2),
            
            # Impact metrics - Monthly/Paycheck
            'gap_per_month': round(gap_per_month, 2),
            'gap_per_paycheck': round(gap_per_paycheck, 2),
            
            # Impact metrics - Career
            'lifetime_loss': round(lifetime_loss, 2),
            'retirement_loss': round(retirement_loss, 2),
            'retirement_loss_annual': round(retirement_gap_annual, 2),
            'years_behind': round(years_behind, 1),
            
            # Negotiation guidance
            'negotiation_target': round(male_adjusted, 2),
            'negotiation_increase_dollars': round(gap_dollars, 2),
            'negotiation_increase_percent': round(negotiation_increase_percent, 1),
            
            # Contextual comparison
            'industry_average_gap': industry_avg_gap,
            'national_average_gap': national_avg_gap,
            'gap_vs_industry': round(gap_vs_industry, 1),
            'gap_vs_national': round(gap_vs_national, 1),
            
            # Formatted strings (for easy display)
            'female_salary_formatted': format_currency(female_adjusted),
            'male_salary_formatted': format_currency(male_adjusted),
            'gap_dollars_formatted': format_currency(gap_dollars),
            'gap_per_month_formatted': format_currency(gap_per_month),
            'gap_per_paycheck_formatted': format_currency(gap_per_paycheck),
            'lifetime_loss_formatted': format_currency(lifetime_loss),
            'retirement_loss_formatted': format_currency(retirement_loss),
            'negotiation_target_formatted': format_currency(male_adjusted),
            'negotiation_increase_formatted': format_currency(gap_dollars),
            
            # Data source
            'data_source': data_source,
            'used_wolfram': bool(used_wolfram),
            'adjustments': {
                'age_group': age_group,
                'education': education,
                'role_gap_percent': round(role_gap * 100, 1),
                'age_multiplier': round(age_multiplier, 2),
                'education_multiplier': round(education_multiplier, 2),
                'adjusted_gap_percent': round(adjusted_gap * 100, 1)
            },
            'wolfram_data': wolfram_data,
            
            # Additional context
            'base_male_salary': male_base,
            'base_female_salary': female_base,
            'experience_multiplier': round(male_adjusted / male_base, 2) if male_base > 0 else 1.0
        }
        
        return result

    
    def get_available_jobs(self):
        """
        Get list of available job titles in the database.
        Filters to show only STEM roles.
        
        Returns:
            list: List of job title dictionaries with title and industry (STEM only)
        """
        stem_industries = ['Engineering', 'STEM', 'Technology']
        jobs = []
        
        for key, data in self.baseline_data.items():
            # Only include STEM roles
            if data.get('industry') in stem_industries:
                jobs.append({
                    'key': key,
                    'title': data['title'],
                    'industry': data['industry'],
                    'base_gap': data['gap_percent']
                })
        
        # Sort by industry, then title
        jobs.sort(key=lambda x: (x['industry'], x['title']))
        
        return jobs

    def search_jobs_by_name(self, search_query):
        """
        Search for jobs by name/title, returning STEM roles that match.
        Can use Wolfram|Alpha to query for additional job data if needed.
        
        Args:
            search_query (str): Job title or partial title to search for
            
        Returns:
            list: List of matching job dictionaries
        """
        stem_industries = ['Engineering', 'STEM', 'Technology']
        query_lower = search_query.lower()
        matches = []
        
        # First, search in baseline data for exact/partial matches
        for key, data in self.baseline_data.items():
            if data.get('industry') in stem_industries:
                if query_lower in data['title'].lower():
                    matches.append({
                        'key': key,
                        'title': data['title'],
                        'industry': data['industry'],
                        'base_gap': data['gap_percent'],
                        'source': 'baseline'
                    })
        
        # If we have a Wolfram Cloud endpoint configured and we still need matches,
        # try querying the Wolfram Language Cloud for candidate roles.
        wolfram_cloud_url = os.getenv('WOLFRAM_CLOUD_API_URL')
        if wolfram_cloud_url and len(matches) < 5:
            try:
                # Call our Wolfram Language Cloud APIFunction; it may return:
                #  - {"candidates": ["Job Title A", "Job Title B"]}
                #  - {"salary": 123456}
                wc = self._query_wolfram_language_cloud(search_query)
                if wc:
                    # If Wolfram returned structured candidates, add them
                    if isinstance(wc, dict) and wc.get('candidates') and isinstance(wc['candidates'], list):
                        for cand in wc['candidates']:
                            key = cand.lower().replace(' ', '_')
                            if not any(m['key'] == key for m in matches):
                                matches.append({
                                    'key': key,
                                    'title': cand,
                                    'industry': 'STEM',
                                    'base_gap': 17.0,
                                    'source': 'wolfram_cloud'
                                })
                    else:
                        # If Wolfram returned a salary or a single title, synthesize an entry
                        title = search_query.title()
                        potential_job = {
                            'key': title.lower().replace(' ', '_'),
                            'title': title,
                            'industry': 'STEM',
                            'base_gap': 17.0,
                            'source': 'wolfram_cloud'
                        }
                        if not any(m['key'] == potential_job['key'] for m in matches):
                            matches.append(potential_job)
            except Exception as e:
                print(f"Warning: Wolfram Cloud query failed for '{search_query}': {e}")
        
        # Sort by relevance (exact matches first)
        matches.sort(key=lambda x: (
            not x['title'].lower().startswith(query_lower),  # Exact start matches first
            x['title']  # Then alphabetical
        ))
        
        return matches


# Test the analyzer
if __name__ == '__main__':
    print("=" * 70)
    print("PAYFAIR ANALYZER - TEST")
    print("=" * 70)
    
    # Create analyzer
    analyzer = PayFairAnalyzer()
    
    print(f"\n✓ Loaded {len(analyzer.baseline_data)} job roles from baseline data")
    
    # Test cases
    test_cases = [
        ("Software Engineer", 0, "United States"),
        ("Software Engineer", 5, "California"),
        ("Data Scientist", 3, "United States"),
        ("Registered Nurse", 10, "United States"),
    ]
    
    for job, years, location in test_cases:
        print(f"\n{'-' * 70}")
        print(f"Testing: {job} with {years} years experience in {location}")
        print('-' * 70)
        
        result = analyzer.analyze_pay_gap(job, years, location)
        
        if result['success']:
            print(f"\n📊 PAY ANALYSIS: {result['job_title']}")
            print(f"   Industry: {result['industry']}")
            print(f"   Experience: {result['years_experience']} years")
            
            print(f"\n💰 SALARY ESTIMATES")
            print(f"   Your Salary (Female): {result['female_salary_formatted']}")
            print(f"   Male Counterpart:     {result['male_salary_formatted']}")
            
            print(f"\n📉 THE GAP")
            print(f"   Annual Gap:      {result['gap_dollars_formatted']} ({result['gap_percent']}%)")
            print(f"   Per Dollar:      Women earn ${result['cents_per_dollar']:.2f} per $1 men earn")
            print(f"   Per Month:       {result['gap_per_month_formatted']} lost each month")
            print(f"   Per Paycheck:    {result['gap_per_paycheck_formatted']} lost biweekly")
            
            print(f"\n⏰ CAREER IMPACT")
            print(f"   Lifetime Loss:   {result['lifetime_loss_formatted']} (30 years)")
            print(f"   Retirement Loss: {result['retirement_loss_formatted']} (401k)")
            print(f"   Years Behind:    {result['years_behind']} extra years to earn same total")
            
            print(f"\n💡 NEGOTIATION GUIDANCE")
            print(f"   Target Salary:   {result['negotiation_target_formatted']}")
            print(f"   Ask For:         {result['negotiation_increase_formatted']} more")
            print(f"   Increase Needed: {result['negotiation_increase_percent']}%")
            
            print(f"\n📊 CONTEXT")
            print(f"   Your Gap:        {result['gap_percent']}%")
            print(f"   Industry Avg:    {result['industry_average_gap']}%")
            print(f"   National Avg:    {result['national_average_gap']}%")
            if result['gap_vs_national'] > 0:
                print(f"   Your gap is {abs(result['gap_vs_national'])}% WORSE than national average")
            else:
                print(f"   Your gap is {abs(result['gap_vs_national'])}% BETTER than national average")
            
            print(f"\n   Data Source: {result['data_source']}")
        else:
            print(f"\n✗ Error: {result['error']}")
        
    
    # Show available jobs
    print(f"\n{'-' * 70}")
    print("Available Job Titles:")
    print('-' * 70)
    jobs = analyzer.get_available_jobs()
    for job in jobs[:10]:  # Show first 10
        print(f"  • {job['title']} ({job['industry']}) - {job['base_gap']}% gap")
    
    print(f"\n✅ PayFair Analyzer test complete!")