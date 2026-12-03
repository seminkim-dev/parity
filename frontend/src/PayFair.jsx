import React, { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import axios from 'axios';
import './PayFair.css';

// SVG Icon components (custom, no emoji, no copyright)
const IconGapAnalysis = () => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <rect x="3" y="3" width="7" height="14" strokeWidth="2" />
    <rect x="14" y="8" width="7" height="9" strokeWidth="2" />
    <line x1="10" y1="18" x2="18" y2="18" strokeWidth="2" />
  </svg>
);

const IconClock = () => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <circle cx="12" cy="12" r="10" strokeWidth="2" />
    <polyline points="12 6 12 12 16 14" strokeWidth="2" />
  </svg>
);

const IconDollar = () => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M12 1v22M17 5H9a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Z" strokeWidth="2" />
  </svg>
);

const IconRetirement = () => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M12 2L15 10H23L17 15L19 23L12 18L5 23L7 15L1 10H9L12 2Z" strokeWidth="2" />
  </svg>
);

const IconAction = () => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" strokeWidth="2" />
    <polyline points="13 2 13 9 20 9" strokeWidth="2" />
    <line x1="9" y1="13" x2="15" y2="13" strokeWidth="2" />
    <line x1="9" y1="17" x2="15" y2="17" strokeWidth="2" />
  </svg>
);

const IconBalance = () => (
  <svg className="icon-title" viewBox="0 0 24 24" fill="none" stroke="currentColor">
    {/* Balance scale */}
    <line x1="12" y1="2" x2="12" y2="15" strokeWidth="2.5" />
    <line x1="6" y1="15" x2="18" y2="15" strokeWidth="2" />
    {/* Left pan */}
    <path d="M4 8h6v3H4z" strokeWidth="1.5" />
    <line x1="7" y1="8" x2="7" y2="11" strokeWidth="1.5" />
    {/* Right pan with money bag */}
    <path d="M14 8h6v3h-6z" strokeWidth="1.5" />
    <line x1="17" y1="8" x2="17" y2="11" strokeWidth="1.5" />
    {/* Money bag on right */}
    <circle cx="17" cy="6" r="1.5" fill="currentColor" />
    <path d="M15.5 6.5c0-1 1.5-2 1.5-2s1.5 1 1.5 2" strokeWidth="1.5" />
  </svg>
);

const formatYears = (n) => `${n} ${Number(n) === 1 ? 'year' : 'years'}`;

function PayFair() {
  const [formData, setFormData] = useState({
    job_title: '',
    years_experience: '',
    location: 'United States',
    age: '',
    education: ''
  });

  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [availableJobs, setAvailableJobs] = useState([
    // Initial 15 engineering roles
    { key: 'software-engineer', title: 'Software Engineer', industry: 'Engineering', base_gap: 18.3 },
    { key: 'mechanical-engineer', title: 'Mechanical Engineer', industry: 'Engineering', base_gap: 16.4 },
    { key: 'electrical-engineer', title: 'Electrical Engineer', industry: 'Engineering', base_gap: 16.5 },
    { key: 'civil-engineer', title: 'Civil Engineer', industry: 'Engineering', base_gap: 16.2 },
    { key: 'chemical-engineer', title: 'Chemical Engineer', industry: 'Engineering', base_gap: 16.7 },
    { key: 'systems-engineer', title: 'Systems Engineer', industry: 'Engineering', base_gap: 16.9 },
    { key: 'aerospace-engineer', title: 'Aerospace Engineer', industry: 'Engineering', base_gap: 16.0 },
    { key: 'devops-engineer', title: 'DevOps Engineer', industry: 'Engineering', base_gap: 16.4 },
    { key: 'machine-learning-engineer', title: 'Machine Learning Engineer', industry: 'Engineering', base_gap: 17.0 },
    { key: 'quantum-engineer', title: 'Quantum Engineer', industry: 'Engineering', base_gap: 17.9 },
    { key: 'biomedical-engineer', title: 'Biomedical Engineer', industry: 'Engineering', base_gap: 16.2 },
    { key: 'environmental-engineer', title: 'Environmental Engineer', industry: 'Engineering', base_gap: 16.0 },
    { key: 'petroleum-engineer', title: 'Petroleum Engineer', industry: 'Engineering', base_gap: 17.1 },
    { key: 'structural-engineer', title: 'Structural Engineer', industry: 'Engineering', base_gap: 16.8 },
    { key: 'telecommunications-engineer', title: 'Telecommunications Engineer', industry: 'Engineering', base_gap: 16.6 }
  ]);
  const [showJobList, setShowJobList] = useState(false);
  const [jobSearch, setJobSearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [showLocationList, setShowLocationList] = useState(false);
  const [locationSearch, setLocationSearch] = useState('');
  const [formCollapsed, setFormCollapsed] = useState(false);

  const locations = ['California', 'New York', 'Texas', 'Florida', 'Illinois', 'Pennsylvania'];
  const educationOptions = ['B.A.', 'B.S.', 'M.A.', 'M.S.', 'MBA', 'Ph.D.', 'Associate', 'Bootcamp', 'Other'];

  // Load available jobs when component mounts
  React.useEffect(() => {
    fetchAvailableJobs();
  }, []);

  // Close dropdowns when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (event) => {
      const inputSection = document.querySelector('.input-section');
      if (inputSection && !inputSection.contains(event.target)) {
        setShowJobList(false);
        setShowLocationList(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchAvailableJobs = async () => {
    // Fallback engineering roles only
    const dummyJobs = [
      { key: 'software-engineer', title: 'Software Engineer', industry: 'Engineering', base_gap: 18.3 },
      { key: 'mechanical-engineer', title: 'Mechanical Engineer', industry: 'Engineering', base_gap: 16.4 },
      { key: 'electrical-engineer', title: 'Electrical Engineer', industry: 'Engineering', base_gap: 16.5 },
      { key: 'civil-engineer', title: 'Civil Engineer', industry: 'Engineering', base_gap: 16.2 },
      { key: 'chemical-engineer', title: 'Chemical Engineer', industry: 'Engineering', base_gap: 16.7 },
      { key: 'systems-engineer', title: 'Systems Engineer', industry: 'Engineering', base_gap: 16.9 },
      { key: 'aerospace-engineer', title: 'Aerospace Engineer', industry: 'Engineering', base_gap: 16.0 },
      { key: 'devops-engineer', title: 'DevOps Engineer', industry: 'Engineering', base_gap: 16.4 },
      { key: 'machine-learning-engineer', title: 'Machine Learning Engineer', industry: 'Engineering', base_gap: 17.0 },
      { key: 'quantum-engineer', title: 'Quantum Engineer', industry: 'Engineering', base_gap: 17.9 },
      { key: 'biomedical-engineer', title: 'Biomedical Engineer', industry: 'Engineering', base_gap: 16.2 },
      { key: 'environmental-engineer', title: 'Environmental Engineer', industry: 'Engineering', base_gap: 16.0 },
      { key: 'petroleum-engineer', title: 'Petroleum Engineer', industry: 'Engineering', base_gap: 17.1 },
      { key: 'structural-engineer', title: 'Structural Engineer', industry: 'Engineering', base_gap: 16.8 },
      { key: 'telecommunications-engineer', title: 'Telecommunications Engineer', industry: 'Engineering', base_gap: 16.6 }
    ];

    try {
      const response = await axios.get('http://localhost:5001/api/payfair/jobs', {
        timeout: 5000
      });
      console.log('Jobs response:', response.data);

      // Handle successful response
      if (response.data && response.data.jobs && Array.isArray(response.data.jobs)) {
        setAvailableJobs(response.data.jobs);
        console.log('Jobs loaded from backend:', response.data.jobs);
      } else {
        console.warn('Invalid jobs response format, using engineering roles');
        setAvailableJobs(dummyJobs);
      }
    } catch (err) {
      console.error('Error fetching jobs from backend:', err.message);
      console.log('Using engineering roles as fallback');
      // Use engineering roles if backend is unavailable
      setAvailableJobs(dummyJobs);
    }
  };

  const filteredJobs = jobSearch.length > 0
    ? (searchResults.length > 0 ? searchResults : availableJobs.filter(job =>
      job.title.toLowerCase().includes(jobSearch.toLowerCase())
    ))
    : availableJobs;

  const searchJobsByName = async (query) => {
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }

    try {
      const response = await axios.get('http://localhost:5001/api/payfair/jobs/search', {
        params: { q: query },
        timeout: 3000
      });

      if (response.data && response.data.jobs) {
        setSearchResults(response.data.jobs);
        console.log('Search results from backend:', response.data.jobs);
      }
    } catch (err) {
      console.error('Search failed, using local filter:', err.message);
      // Fall back to local filtering if search API fails
      setSearchResults([]);
    }
  };

  const filteredLocations = locations.filter(loc =>
    loc.toLowerCase().includes(locationSearch.toLowerCase())
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResults(null);

    try {
      const response = await axios.post('http://localhost:5001/api/payfair', formData);

      if (response.data.success) {
        setResults(response.data);
        setFormCollapsed(true);
      } else {
        setError(response.data.error);
      }
    } catch (err) {
      const apiError = err.response?.data?.error;
      if (!err.response) {
        setError('Cannot reach the Parity API (http://localhost:5001). Is the backend server running?');
      } else if (apiError) {
        setError(apiError);
      } else {
        setError('Failed to analyze pay gap. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Custom tooltip for salary chart
  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const isYourSalary = payload[0].name === 'Your Salary';
      const label = isYourSalary ? 'Your Salary' : 'Salary';
      return (
        <div style={{
          backgroundColor: '#fff',
          padding: '8px 12px',
          borderRadius: '4px',
          border: '1px solid #ccc',
          fontSize: '0.9em',
          fontWeight: '600'
        }}>
          {label}: ${payload[0].value.toLocaleString()}
        </div>
      );
    }
    return null;
  };

  const salaryChartData = results ? [
    {
      name: 'Your Salary',
      value: results.female_salary,
      fill: '#e8567d'
    },
    {
      name: 'Male Counterpart',
      value: results.male_salary,
      fill: '#3b82f6'
    }
  ] : [];

  return (
    <div className="payfair-container">
      <div className="payfair-header">
        <div className="title-with-icon">
          <IconBalance />
          <h1>Parity</h1>
        </div>
        <p className="tagline">Discover salary inequity in your role</p>
      </div>

      <div className={`payfair-content ${results ? 'has-results' : ''}`}>
        {/* Input Form */}
        <div className={`input-section ${formCollapsed ? 'collapsed' : ''}`}>
          {formCollapsed && results && (
            <div className="form-summary" onClick={() => setFormCollapsed(false)}>
              <div className="summary-header">
                <h4>Analysis Settings</h4>
                <span className="expand-icon">▼</span>
              </div>
              <div className="summary-content">
                <div className="summary-item">
                  <span className="summary-label">Role:</span>
                  <span className="summary-value">{results.job_title}</span>
                </div>
                <div className="summary-item">
                  <span className="summary-label">Experience:</span>
                  <span className="summary-value">{formatYears(results.years_experience)}</span>                </div>
                <div className="summary-item">
                  <span className="summary-label">Location:</span>
                  <span className="summary-value">{results.location}</span>
                </div>
                <div className="summary-item">
                  <span className="summary-label">Education:</span>
                  <span className="summary-value">{formData.education || 'Not specified'}</span>
                </div>
              </div>
              <div className="summary-footer">
                <small>Click to adjust settings</small>
              </div>
            </div>
          )}
          <div className={`form-content ${formCollapsed ? 'hidden' : ''}`}>
            <form onSubmit={handleSubmit}>
              <div className="form-grid two-col">
                {/* Job Title Dropdown */}
                <div className="form-group">
                  <label>Job Title</label>
                  <div className="dropdown-wrapper">
                    <input
                      type="text"
                      placeholder="Search or select job..."
                      value={formData.job_title}
                      onChange={(e) => {
                        const value = e.target.value;
                        setFormData({ ...formData, job_title: value });
                        setJobSearch(value);
                        setShowJobList(true);
                        // Search for matching jobs in backend
                        searchJobsByName(value);
                      }}
                      onFocus={() => setShowJobList(true)}
                      className="dropdown-input"
                    />
                    {showJobList && (
                      <div className="dropdown-list">
                        {filteredJobs.length > 0 ? (
                          filteredJobs.map((job) => (
                            <div
                              key={job.key}
                              className="dropdown-item"
                              onClick={() => {
                                setFormData({ ...formData, job_title: job.title });
                                setJobSearch(job.title);
                                setShowJobList(false);
                              }}
                            >
                              <span className="item-title">{job.title}</span>
                            </div>
                          ))
                        ) : (
                          <div className="dropdown-item" style={{ color: '#999', cursor: 'default' }}>
                            Loading jobs...
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Location Dropdown */}
                <div className="form-group">
                  <label>Location</label>
                  <div className="dropdown-wrapper">
                    <input
                      type="text"
                      placeholder="Search or select location..."
                      value={locationSearch}
                      onChange={(e) => {
                        setLocationSearch(e.target.value);
                        setShowLocationList(true);
                      }}
                      onFocus={() => setShowLocationList(true)}
                      className="dropdown-input"
                    />
                    {showLocationList && filteredLocations.length > 0 && (
                      <div className="dropdown-list">
                        {filteredLocations.map((location) => (
                          <div
                            key={location}
                            className="dropdown-item"
                            onClick={() => {
                              setFormData({ ...formData, location });
                              setLocationSearch(location);
                              setShowLocationList(false);
                            }}
                          >
                            {location}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="form-grid two-col">
                {/* Years of Experience */}
                <div className="form-group">
                  <label>Years of Experience</label>
                  <div className="input-with-controls">
                    <input
                      type="text"
                      value={formData.years_experience}
                      onChange={(e) => setFormData({ ...formData, years_experience: e.target.value })}
                      placeholder="e.g., 5"
                      className="form-input"
                    />
                    <button
                      type="button"
                      className="control-btn"
                      onClick={() => {
                        const current = parseInt(formData.years_experience) || 0;
                        if (current > 0) setFormData({ ...formData, years_experience: String(current - 1) });
                      }}
                    >
                      −
                    </button>
                    <button
                      type="button"
                      className="control-btn"
                      onClick={() => {
                        const current = parseInt(formData.years_experience) || 0;
                        if (current < 50) setFormData({ ...formData, years_experience: String(current + 1) });
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Age */}
                <div className="form-group">
                  <label>Age</label>
                  <div className="input-with-controls">
                    <input
                      type="text"
                      value={formData.age}
                      onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                      placeholder="e.g., 28 or 30-49"
                      className="form-input"
                    />
                    <button
                      type="button"
                      className="control-btn"
                      onClick={() => {
                        const current = parseInt(formData.age) || 0;
                        if (current > 16) setFormData({ ...formData, age: String(current - 1) });
                      }}
                    >
                      −
                    </button>
                    <button
                      type="button"
                      className="control-btn"
                      onClick={() => {
                        const current = parseInt(formData.age) || 0;
                        if (current < 100) setFormData({ ...formData, age: String(current + 1) });
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="form-grid two-col">
                {/* Education Dropdown */}
                <div className="form-group full-span">
                  <label>Education</label>
                  <div className="dropdown-wrapper">
                    <select
                      value={formData.education}
                      onChange={(e) => setFormData({ ...formData, education: e.target.value })}
                      className="dropdown-input"
                    >
                      <option value="">Select degree...</option>
                      {educationOptions.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <button type="submit" className="analyze-btn" disabled={loading || !formData.job_title || !formData.years_experience}>
                {loading ? 'Analyzing...' : 'Analyze Pay Gap'}
              </button>
            </form>

            {results && !formCollapsed && (
              <button
                type="button"
                className="collapse-btn"
                onClick={() => setFormCollapsed(true)}
              >
                Collapse Form ▲
              </button>
            )}
          </div>

          {error && (
            <div className="error-message">
              <strong>Error:</strong> {error}
            </div>
          )}
        </div>

        {/* Results Display */}
        {results && (
          <div className="results-section">
            {/* Header */}
            <div className="results-header">
              <h2>{results.job_title}</h2>
              <div className="results-meta">
                <span>{formatYears(results.years_experience)} experience</span>                <span>•</span>
                <span>{results.location}</span>
                {formData.education && (
                  <>
                    <span>•</span>
                    <span>Education: {formData.education}</span>
                  </>
                )}
              </div>
              <div className="results-source-top">
                <div className="source-content">
                  <svg className="source-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <circle cx="12" cy="12" r="10" strokeWidth="2" />
                    <path d="M12 6v6m0 4v0" strokeWidth="2" />
                  </svg>
                  <div className="source-text">
                    {results.used_wolfram && (
                      <div style={{ marginBottom: '12px', fontSize: '0.85em', fontStyle: 'italic' }}>
                        <strong>Note:</strong> Salary data for this role from <a href="https://www.wolframalpha.com/" target="_blank" rel="noreferrer">Wolfram|Alpha</a>
                      </div>
                    )}
                    <strong>Data Sources</strong>
                    <div style={{ marginTop: '8px', fontSize: '0.9em', lineHeight: '1.6' }}>
                      <div>• <a href="https://www.bls.gov/oes/" target="_blank" rel="noreferrer">BLS Occupational Employment & Wages (2024)</a></div>
                      <div>• <a href="https://www.census.gov/programs-surveys/acs" target="_blank" rel="noreferrer">U.S. Census American Community Survey (2024)</a></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Salary Comparison Chart */}
            <div className="chart-container">
              <h3>Salary Comparison</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={salaryChartData}>
                  <XAxis dataKey="name" />
                  <YAxis tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                    {salaryChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* The Gap */}
            <div className="gap-section">
              <div className="section-header">
                <IconGapAnalysis />
                <h3>The Gap</h3>
              </div>
              <div className="stat-grid">
                <div className="stat-card highlight">
                  <div className="stat-value">{results.gap_dollars_formatted}</div>
                  <div className="stat-label">Annual Gap</div>
                  <div className="stat-sublabel">{results.gap_percent}% difference</div>
                </div>

                <div className="stat-card">
                  <div className="stat-value">${results.cents_per_dollar.toFixed(2)}</div>
                  <div className="stat-label">Per Dollar</div>
                  <div className="stat-sublabel">Women earn per $1 men earn</div>
                </div>

                <div className="stat-card">
                  <div className="stat-value">{results.gap_per_month_formatted}</div>
                  <div className="stat-label">Per Month</div>
                  <div className="stat-sublabel">Lost each month</div>
                </div>

                <div className="stat-card">
                  <div className="stat-value">{results.gap_per_paycheck_formatted}</div>
                  <div className="stat-label">Per Paycheck</div>
                  <div className="stat-sublabel">Lost biweekly</div>
                </div>
              </div>
            </div>

            {/* Career Impact */}
            <div className="impact-section">
              <div className="section-header">
                <IconClock />
                <h3>Career Impact</h3>
              </div>
              <div className="impact-grid">
                <div className="impact-card">
                  <div className="impact-icon"><IconDollar /></div>
                  <div className="impact-value">{results.lifetime_loss_formatted}</div>
                  <div className="impact-label">Lifetime Loss</div>
                  <div className="impact-sublabel">Over 30 years</div>
                </div>

                <div className="impact-card">
                  <div className="impact-icon"><IconRetirement /></div>
                  <div className="impact-value">{results.retirement_loss_formatted}</div>
                  <div className="impact-label">Retirement Savings Lost</div>
                  <div className="impact-sublabel">401(k) with 6% contribution</div>
                </div>

                <div className="impact-card">
                  <div className="impact-icon"><IconAction /></div>
                  <div className="impact-value">{results.years_behind.toFixed(1)} years</div>
                  <div className="impact-label">Extra Work Needed</div>
                  <div className="impact-sublabel">To earn the same total</div>
                </div>
              </div>
            </div>

            {/* Negotiation Guidance */}
            <div className="negotiation-section">
              <div className="section-header">
                <IconAction />
                <h3>Take Action</h3>
              </div>
              <div className="negotiation-card">
                <div className="negotiation-main">
                  <div className="negotiation-label">Negotiation Target</div>
                  <div className="negotiation-value">{results.negotiation_target_formatted}</div>
                  <div className="negotiation-sublabel">
                    Ask for a {results.negotiation_increase_percent}% increase
                    ({results.negotiation_increase_formatted} more)
                  </div>
                </div>
                <div className="negotiation-tips">
                  <p><strong>How to negotiate:</strong></p>
                  <ul>
                    <li>Research market rates (you just did!)</li>
                    <li>Document your accomplishments</li>
                    <li>Practice your pitch</li>
                    <li>Be confident - data backs you up</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Context */}
            <div className="context-section">
              <div className="section-header">
                <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <circle cx="12" cy="12" r="10" strokeWidth="2" />
                  <path d="M12 6v6l4 2" strokeWidth="2" />
                </svg>
                <h3>Data Insights</h3>
              </div>
              <div className="context-stats">
                <div className="context-item">
                  <span className="context-label">Your Gap:</span>
                  <span className="context-value">{results.gap_percent}%</span>
                </div>
                <div className="context-item">
                  <span className="context-label">Industry Average:</span>
                  <span className="context-value">{results.industry_average_gap}%</span>
                </div>
                <div className="context-item">
                  <span className="context-label">National Average:</span>
                  <span className="context-value">{results.national_average_gap}%</span>
                </div>
              </div>
              {results.gap_vs_national !== 0 && (
                <div className={`context-comparison ${results.gap_vs_national > 0 ? 'worse' : 'better'}`}>
                  Your gap is <strong>{Math.abs(results.gap_vs_national)}%</strong> {results.gap_vs_national > 0 ? 'worse' : 'better'} than the national average
                </div>
              )}
            </div>

            {/* Data Attribution Footer */}
            <div className="data-attribution">
              {results.used_wolfram ? (
                <p><small>✓ This analysis uses real-time market data from Wolfram|Alpha combined with U.S. government statistics for enhanced accuracy.</small></p>
              ) : (
                <p><small>Based on U.S. Bureau of Labor Statistics and Census Bureau data.</small></p>)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default PayFair;