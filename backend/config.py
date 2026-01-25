"""
Parity Configuration File
API keys and settings for PayFair and SpeakFair modules
"""

# Wolfram|Alpha API Key
WOLFRAM_API_KEY = 'QY2EV8YK55'

# Flask settings
DEBUG = True
HOST = '0.0.0.0'
PORT = 5000

# CORS settings (allow React frontend to connect)
CORS_ORIGINS = ['http://localhost:3000']

# API rate limits (Wolfram free tier)
WOLFRAM_MONTHLY_LIMIT = 2000
WOLFRAM_DAILY_LIMIT = 100

# App metadata
APP_NAME = 'Parity'
VERSION = '1.0.0'
HACKATHON = 'RoseHack 2026'
"""
Parity Configuration File
Loads sensitive data from .env file
"""

import os
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# Wolfram|Alpha API Key (loaded from .env)
WOLFRAM_API_KEY = os.getenv('WOLFRAM_API_KEY')

# Wolfram Language Cloud API for NLP (SpeakFair module)
WOLFRAM_CLOUD_API_URL = os.getenv('WOLFRAM_CLOUD_API_URL')

# Flask settings
DEBUG = True
HOST = '0.0.0.0'
PORT = 5000

# CORS settings
CORS_ORIGINS = ['http://localhost:3000']

# API rate limits
WOLFRAM_MONTHLY_LIMIT = 2000
WOLFRAM_DAILY_LIMIT = 100

# App metadata
APP_NAME = 'Parity'
VERSION = '1.0.0'
HACKATHON = 'RoseHack 2026'