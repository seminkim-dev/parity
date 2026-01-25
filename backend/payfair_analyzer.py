"""
PayFair Analyzer - Gender Pay Gap Analysis Module
Calculates salary inequity using Wolfram|Alpha and BLS baseline data
"""

import json
import wolframalpha
from pathlib import Path
import sys
from pathlib import Path

# Add parent directory to path for imports
sys.path.append(str(Path(__file__).parent.parent))

from backend.config import WOLFRAM_API_KEY
from backend.salary_utils import (
    calculate_experience_adjustment,
    calculate_lifetime_earnings_loss,
    format_currency,
    calculate_gap_percentage
)


class PayFairAnalyzer:
    """
    Analyzes gender pay gaps for various job roles.
    Uses Wolfram|Alpha API with fallback to BLS baseline data.
    """
    
    def __init__(self):
        """Initialize PayFair analyzer with Wolfram client and baseline data"""
        self.wolfram_client = wolframalpha.Client(WOLFRAM_API_KEY)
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
    
    def _query_wolfram_salary(self, job_title, location="United States"):
        """
        Query Wolfram|Alpha for salary data.
        
        Args:
            job_title (str): Job title to query
            location (str): Geographic location
            
        Returns:
            dict or None: Salary data if successful, None if failed
        """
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
    
    def analyze_pay_gap(self, job_title, years_experience=0, location="United States"):
        """
        Analyze pay gap for a given job role.
        
        Args:
            job_title (str): Job title to analyze
            years_experience (int): Years of work experience
            location (str): Geographic location
            
        Returns:
            dict: Analysis results including salary estimates and gap calculations
        """
        
        # Try Wolfram first (real-time data)
        wolfram_data = self._query_wolfram_salary(job_title, location)
        
        # Get baseline data (always, for fallback and gap calculation)
        baseline_data = self._get_baseline_salary_data(job_title)
        
        if not baseline_data:
            # Job title not in our database
            return {
                'success': False,
                'error': f"Job title '{job_title}' not found in database. Try: Software Engineer, Data Scientist, Registered Nurse, etc.",
                'available_titles': list(self.baseline_data.keys())[:10]  # Show first 10 options
            }
        
        # Use baseline data for male/female salary breakdown
        male_base = baseline_data['male_median']
        female_base = baseline_data['female_median']
        industry = baseline_data['industry']
        
        # Adjust for experience using tiered growth model
        male_adjusted = calculate_experience_adjustment(male_base, years_experience, industry)
        female_adjusted = calculate_experience_adjustment(female_base, years_experience, industry)
        
        # Calculate gaps
        gap_dollars = male_adjusted - female_adjusted
        gap_percent = calculate_gap_percentage(male_adjusted, female_adjusted)
        lifetime_loss = calculate_lifetime_earnings_loss(gap_dollars, years_remaining=30)
        
        # Calculate what percentage women earn per dollar men earn
        cents_per_dollar = round((female_adjusted / male_adjusted) * 100, 1) if male_adjusted > 0 else 0
        
        # Build result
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
        
        # Industry comparison (from baseline data)
        industry_avg_gap = baseline_data.get('gap_percent', gap_percent)
        national_avg_gap = 16.0  # 2024 US national average
        gap_vs_industry = gap_percent - industry_avg_gap
        gap_vs_national = gap_percent - national_avg_gap
        
        # Build result
        result = {
            'success': True,
            'job_title': baseline_data['title'],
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
            'data_source': baseline_data['source'],
            'used_wolfram': wolfram_data is not None,
            
            # Additional context
            'base_male_salary': male_base,
            'base_female_salary': female_base,
            'experience_multiplier': round(male_adjusted / male_base, 2) if male_base > 0 else 1.0
        }
        
        return result
    
    def get_available_jobs(self):
        """
        Get list of available job titles in the database.
        
        Returns:
            list: List of job title dictionaries with title and industry
        """
        jobs = []
        for key, data in self.baseline_data.items():
            jobs.append({
                'key': key,
                'title': data['title'],
                'industry': data['industry'],
                'base_gap': data['gap_percent']
            })
        
        # Sort by industry, then title
        jobs.sort(key=lambda x: (x['industry'], x['title']))
        
        return jobs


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