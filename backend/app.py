"""
Parity Backend API
Flask server for PayFair and SpeakFair modules
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
import sys
from pathlib import Path

# Add backend to path for imports
sys.path.insert(0, str(Path(__file__).parent))

from payfair_analyzer import PayFairAnalyzer
from salary_utils import DEMOGRAPHIC_DATA
from config import DEBUG, HOST, PORT, CORS_ORIGINS, APP_NAME, VERSION

# Initialize Flask app
app = Flask(__name__)

# Enable CORS for frontend
CORS(app, resources={
    r"/api/*": {
        "origins": CORS_ORIGINS
    }
})

# Initialize analyzers
payfair = PayFairAnalyzer()

# ============================================================================
# HEALTH CHECK ENDPOINT
# ============================================================================

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint - verify API is running"""
    return jsonify({
        'status': 'healthy',
        'app': APP_NAME,
        'version': VERSION,
        'modules': {
            'payfair': 'active',
            'speakfair': 'pending'
        }
    }), 200


# ============================================================================
# PAYFAIR ENDPOINTS
# ============================================================================

@app.route('/api/payfair', methods=['POST'])
def analyze_payfair():
    """
    Analyze gender pay gap for a job role.
    
    Request body (JSON):
    {
        "job_title": "Software Engineer",
        "years_experience": "5",
        "location": "California",  (optional, defaults to "United States")
        "age": "28"                (optional: user can input any age value or range)
    }
    
    Response:
    {
        "success": true,
        "job_title": "Software Engineer",
        "female_salary": 157323,
        "male_salary": 192467,
        "gap_dollars": 35144,
        "gap_percent": 18.3,
        ...
    }
    """
    
    # Get request data
    data = request.get_json()
    
    if not data:
        return jsonify({
            'success': False,
            'error': 'No data provided'
        }), 400
    
    # Extract parameters
    job_title = data.get('job_title', '').strip()
    years_experience = data.get('years_experience', '')
    location = data.get('location', 'United States')
    age_group = data.get('age_group') or None
    education = data.get('education') or None

    # Validate inputs
    if not job_title:
        return jsonify({
            'success': False,
            'error': 'job_title is required'
        }), 400
    
    # Validate years_experience - convert to int if provided
    try:
        if years_experience:
            years_experience = int(years_experience)
            if years_experience < 0 or years_experience > 50:
                return jsonify({
                    'success': False,
                    'error': 'years_experience must be between 0 and 50'
                }), 400
        else:
            years_experience = 0
    except (TypeError, ValueError):
        return jsonify({
            'success': False,
            'error': 'years_experience must be a number'
        }), 400
    
    # Validate optional demographics against the groups in the BLS data file
    valid_age_groups = DEMOGRAPHIC_DATA['age']['groups']
    if age_group and age_group not in valid_age_groups:
        return jsonify({
            'success': False,
            'error': f"age_group must be one of: {', '.join(valid_age_groups)}"
        }), 400

    valid_education = DEMOGRAPHIC_DATA['education']['groups']
    if education and education not in valid_education:
        return jsonify({
            'success': False,
            'error': f"education must be one of: {', '.join(valid_education)}"
        }), 400

    # Analyze pay gap
    result = payfair.analyze_pay_gap(
        job_title, years_experience, location,
        age_group=age_group, education=education
    )

    # Return result
    if result['success']:
        return jsonify(result), 200
    else:
        return jsonify(result), 404

@app.route('/api/payfair/demographics', methods=['GET'])
def get_demographic_options():
    """List the age groups and education levels the API accepts, with display labels."""
    def to_options(groups):
        return [{'key': key, 'label': group['label']} for key, group in groups.items()]

    return jsonify({
        'success': True,
        'age_groups': to_options(DEMOGRAPHIC_DATA['age']['groups']),
        'education_levels': to_options(DEMOGRAPHIC_DATA['education']['groups'])
    }), 200

@app.route('/api/payfair/jobs', methods=['GET'])
def get_available_jobs():
    """
    Get list of available job titles in the database (STEM only).
    
    Response:
    {
        "success": true,
        "count": 30,
        "jobs": [
            {
                "key": "software_engineer",
                "title": "Software Engineer",
                "industry": "Engineering",
                "base_gap": 18.3
            },
            ...
        ]
    }
    """
    
    jobs = payfair.get_available_jobs()
    
    return jsonify({
        'success': True,
        'count': len(jobs),
        'jobs': jobs
    }), 200


@app.route('/api/payfair/jobs/search', methods=['GET'])
def search_jobs():
    """
    Search for job titles by name, with Wolfram|Alpha integration for discovery.
    Returns only STEM-related roles.
    
    Query Parameters:
        q (str): Job title or partial title to search for
    
    Response:
    {
        "success": true,
        "count": 5,
        "query": "software",
        "jobs": [
            {
                "key": "software_engineer",
                "title": "Software Engineer",
                "industry": "Engineering",
                "base_gap": 18.3,
                "source": "baseline"
            },
            ...
        ]
    }
    """
    
    search_query = request.args.get('q', '').strip()
    
    if not search_query or len(search_query) < 2:
        return jsonify({
            'success': False,
            'error': 'Search query must be at least 2 characters'
        }), 400
    
    jobs = payfair.search_jobs_by_name(search_query)
    
    return jsonify({
        'success': True,
        'count': len(jobs),
        'query': search_query,
        'jobs': jobs
    }), 200


# ============================================================================
# WOLFRAM NLP ENDPOINTS
# ============================================================================

@app.route('/api/wolfram/extract', methods=['POST'])
def wolfram_extract():
    """
    Extract salary signals and keywords from job posting text using NLP.
    
    Request body (JSON):
    {
        "input": "Senior Software Engineer, 401k and equity offered, remote flexible",
        "task": "extract_salary_signals"
    }
    
    Response:
    {
        "success": true,
        "phrases": ["401k", "equity", "remote", "flexible"],
        "entities": []
    }
    """
    data = request.get_json()
    
    if not data:
        return jsonify({
            'success': False,
            'error': 'No data provided'
        }), 400
    
    input_text = data.get('input', '').lower()
    task = data.get('task', 'extract_salary_signals')
    
    if not input_text:
        return jsonify({
            'success': False,
            'error': 'input text is required'
        }), 400
    
    # Define salary and benefit keywords
    salary_keywords = {
        'compensation': ['salary', 'pay', 'compensation', 'base', 'wage'],
        'equity': ['equity', 'stock', 'options', 'rsu'],
        'bonus': ['bonus', 'incentive', 'performance', 'annual'],
        'benefits': ['401k', '401(k)', 'health', 'insurance', 'dental', 'vision', 'pto', 'vacation', 'parental'],
        'work_style': ['remote', 'flexible', 'hybrid', 'wfh', 'on-site', 'office'],
        'special': ['signing bonus', 'relocation', 'travel', 'housing', 'mentor', 'learning']
    }
    
    # Extract matching phrases
    phrases = []
    for category, keywords in salary_keywords.items():
        for keyword in keywords:
            if keyword in input_text:
                phrases.append(keyword)
    
    # Remove duplicates and return
    phrases = list(set(phrases))
    
    return jsonify({
        'success': True,
        'phrases': sorted(phrases),
        'task': task,
        'text_length': len(input_text)
    }), 200


@app.route('/api/wolfram/tips', methods=['POST'])
def wolfram_tips():
    """
    Generate negotiation tips based on pay gap analysis using Wolfram data insights.
    
    Request body (JSON):
    {
        "input": "{\"gap_percent\": 18.3, \"industry\": \"Engineering\", \"job_title\": \"Software Engineer\"}",
        "task": "negotiation_tips"
    }
    
    Response:
    {
        "success": true,
        "tips": [
            "Document your achievements and quantifiable impact",
            "Request an 18.3% raise based on the Engineering industry gap",
            "Research market benchmarks using Wolfram data",
            ...
        ]
    }
    """
    data = request.get_json()
    
    if not data:
        return jsonify({
            'success': False,
            'error': 'No data provided'
        }), 400
    
    input_str = data.get('input', '{}')
    task = data.get('task', 'negotiation_tips')
    
    # Parse input JSON
    import json
    try:
        input_data = json.loads(input_str) if isinstance(input_str, str) else input_str
    except:
        input_data = {}
    
    gap_percent = input_data.get('gap_percent', 0)
    industry = input_data.get('industry', 'general')
    job_title = input_data.get('job_title', 'position')
    
    # Generate context-aware tips
    tips = [
        "Document your achievements and quantifiable impact",
        f"Request a {gap_percent:.1f}% raise based on the {industry} industry gap",
        "Research market benchmarks using Wolfram data",
        "Highlight specialized skills and experience in your field",
        "Practice negotiation scripts and responses before the conversation",
        f"For {job_title} roles, the market rate is typically higher in tech hubs",
        "Ask for everything in writing once you reach an agreement",
        "Consider total compensation (equity, benefits, PTO) not just base salary",
        "Review salary data from Glassdoor, Levels.fyi, and Blind",
        "Negotiate benefits alongside salary (remote work, signing bonus, etc.)"
    ]
    
    return jsonify({
        'success': True,
        'tips': tips,
        'gap_percent': gap_percent,
        'industry': industry,
        'job_title': job_title,
        'task': task
    }), 200


# ============================================================================
# ERROR HANDLERS
# ============================================================================

@app.errorhandler(404)
def not_found(error):
    """Handle 404 errors"""
    return jsonify({
        'success': False,
        'error': 'Endpoint not found'
    }), 404


@app.errorhandler(500)
def internal_error(error):
    """Handle 500 errors"""
    return jsonify({
        'success': False,
        'error': 'Internal server error'
    }), 500


# ============================================================================
# MAIN - RUN SERVER
# ============================================================================

if __name__ == '__main__':
    print("=" * 70)
    print(f"🚀 {APP_NAME} Backend API Starting...")
    print("=" * 70)
    print(f"\nVersion: {VERSION}")
    print(f"Debug Mode: {DEBUG}")
    print(f"Host: {HOST}")
    print(f"Port: {PORT}")
    print("\nEndpoints:")
    print(f"  • GET  /api/health          - Health check")
    print(f"  • POST /api/payfair         - Analyze pay gap")
    print(f"  • GET  /api/payfair/jobs    - List available jobs")
    print("\n" + "=" * 70)
    print("Press Ctrl+C to stop\n")
    
    app.run(
        host=HOST,
        port=PORT,
        debug=DEBUG,
        use_reloader=False  # Keep a single process so the server stays running
    )