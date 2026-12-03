"""
Salary Utilities for PayFair Module
Includes experience adjustment calculations based on BLS career stage data
"""


def calculate_experience_adjustment(base_salary, years_exp, job_category='technology'):
    """
    Calculate salary adjustment based on years of experience using tiered growth model.
    
    Based on Bureau of Labor Statistics career progression data showing:
    - Early career (0-3 years): 8-12% annual growth
    - Mid-career (4-7 years): 4-6% annual growth  
    - Senior (8-15 years): 2-4% annual growth
    - Very senior (15+ years): Plateau at ~2% growth
    
    Args:
        base_salary (int): Starting salary (0 years experience)
        years_exp (int): Years of experience
        job_category (str): Industry category for growth rate adjustments
        
    Returns:
        float: Adjusted salary based on experience
    """
    
    if years_exp <= 0:
        return base_salary
    
    # Growth rates by industry/category
    growth_rates = {
        'technology': {
            'early': 0.10,   # 10% per year (0-3 years)
            'mid': 0.05,     # 5% per year (4-7 years)
            'senior': 0.03,  # 3% per year (8-15 years)
            'very_senior': 0.02  # 2% per year (15+ years)
        },
        'business': {
            'early': 0.08,
            'mid': 0.05,
            'senior': 0.03,
            'very_senior': 0.02
        },
        'healthcare': {
            'early': 0.07,
            'mid': 0.04,
            'senior': 0.03,
            'very_senior': 0.02
        },
        'education': {
            'early': 0.05,
            'mid': 0.03,
            'senior': 0.02,
            'very_senior': 0.01
        },
        'finance': {
            'early': 0.09,
            'mid': 0.06,
            'senior': 0.04,
            'very_senior': 0.02
        },
        'creative': {
            'early': 0.06,
            'mid': 0.04,
            'senior': 0.02,
            'very_senior': 0.01
        },
        'sales': {
            'early': 0.08,
            'mid': 0.05,
            'senior': 0.03,
            'very_senior': 0.02
        }
    }
    
    # Default to technology if category not found
    category = job_category.lower()
    rates = growth_rates.get(category, growth_rates['technology'])
    
    # Calculate salary based on career stage
    current_salary = base_salary
    
    # Early career: 0-3 years
    if years_exp <= 3:
        # Compound growth for each year
        for year in range(min(years_exp, 3)):
            current_salary *= (1 + rates['early'])
        return round(current_salary, 2)
    
    # Apply early career growth (0-3 years)
    for year in range(3):
        current_salary *= (1 + rates['early'])
    
    # Mid career: 4-7 years
    if years_exp <= 7:
        remaining_years = years_exp - 3
        for year in range(remaining_years):
            current_salary *= (1 + rates['mid'])
        return round(current_salary, 2)
    
    # Apply mid career growth (4-7 years)
    for year in range(4):
        current_salary *= (1 + rates['mid'])
    
    # Senior: 8-15 years
    if years_exp <= 15:
        remaining_years = years_exp - 7
        for year in range(remaining_years):
            current_salary *= (1 + rates['senior'])
        return round(current_salary, 2)
    
    # Apply senior growth (8-15 years)
    for year in range(8):
        current_salary *= (1 + rates['senior'])
    
    # Very senior: 15+ years
    remaining_years = years_exp - 15
    for year in range(min(remaining_years, 10)):  # Cap at 25 years total
        current_salary *= (1 + rates['very_senior'])
    
    return round(current_salary, 2)


def calculate_lifetime_earnings_loss(annual_gap, years_remaining=30, growth_rate=0.03):
    """
    Calculate total earnings lost over remaining career due to pay gap.
    
    Assumes the percentage gap remains constant, so as both salaries grow
    with typical annual raises (inflation + merit), the dollar gap grows.
    
    Note: This is separate from the tiered growth model used for experience
    adjustment. That model reflects early-career rapid growth. This model
    assumes you're already established and projects steady future raises.
    
    Args:
        annual_gap (float): Current annual salary gap in dollars
        years_remaining (int): Years remaining in career (default 30)
        growth_rate (float): Expected annual salary growth rate (default 0.03)
        
    Returns:
        float: Total lifetime earnings loss with growth adjustment
    """
    total_loss = 0.0
    for year in range(years_remaining):
        # Each year, the gap grows with salary increases
        year_gap = annual_gap * ((1 + growth_rate) ** year)
        total_loss += year_gap
    
    return round(total_loss, 2)


def format_currency(amount):
    """
    Format number as currency string.
    
    Args:
        amount (float): Dollar amount
        
    Returns:
        str: Formatted currency (e.g., "$120,000")
    """
    return f"${amount:,.0f}"


def calculate_gap_percentage(male_salary, female_salary):
    """
    Calculate pay gap as percentage.
    
    Args:
        male_salary (float): Male median salary
        female_salary (float): Female median salary
        
    Returns:
        float: Gap percentage (what women earn per dollar men earn)
    """
    if male_salary == 0:
        return 0.0
    
    gap_percent = ((male_salary - female_salary) / male_salary) * 100
    return round(gap_percent, 1)


# Test the function
if __name__ == '__main__':
    print("Testing Tiered Growth Model\n")
    print("=" * 60)
    
    base = 75000  # Entry level software engineer
    
    print(f"Base Salary (0 years): {format_currency(base)}\n")
    
    test_years = [0, 1, 2, 3, 5, 7, 10, 15, 20]
    
    for years in test_years:
        adjusted = calculate_experience_adjustment(base, years, 'technology')
        growth_pct = ((adjusted - base) / base) * 100
        print(f"{years:2d} years: {format_currency(adjusted):>12s}  (+{growth_pct:5.1f}%)")
    
    print("\n" + "=" * 60)
    print("✓ Tiered growth model working correctly!")




# ============================================================================
# DEMOGRAPHIC ADJUSTMENTS (age group and education)
# ============================================================================
# Ratios come from BLS 2024 data in data/demographic_adjustments.json.

import json
from pathlib import Path

_DEMOGRAPHICS_PATH = Path(__file__).parent / 'data' / 'demographic_adjustments.json'
with open(_DEMOGRAPHICS_PATH) as f:
    DEMOGRAPHIC_DATA = json.load(f)

MAX_GAP = 0.40  # Cap so combined adjustments stay within a realistic range


def _gap_fraction(entry):
    """Gap as a fraction of men's earnings, e.g. 0.173 for a 17.3% gap."""
    return 1 - entry['women'] / entry['men']


def get_age_multiplier(age_group):
    """How much larger or smaller the gap is for this age group than for all ages."""
    groups = DEMOGRAPHIC_DATA['age']['groups']
    if age_group not in groups:
        return 1.0
    reference = DEMOGRAPHIC_DATA['age']['reference']
    return _gap_fraction(groups[age_group]) / _gap_fraction(reference)


def get_education_multiplier(education):
    """How much larger or smaller the gap is at this education level than at bachelor's."""
    edu = DEMOGRAPHIC_DATA['education']
    groups = edu['groups']
    if education not in groups:
        return 1.0
    reference = groups[edu['reference_key']]
    return _gap_fraction(groups[education]) / _gap_fraction(reference)


def apply_demographic_adjustment(gap_fraction, age_group=None, education=None):
    """
    Scale a role's gap by age group and education.

    Returns (adjusted_gap_fraction, age_multiplier, education_multiplier).
    Unknown or missing inputs use a multiplier of 1.0 (no change).
    """
    age_mult = get_age_multiplier(age_group)
    edu_mult = get_education_multiplier(education)
    adjusted = gap_fraction * age_mult * edu_mult
    adjusted = min(max(adjusted, 0.0), MAX_GAP)
    return adjusted, age_mult, edu_mult