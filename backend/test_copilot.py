   # Function to calculate compound interest
   ## Growth rates based on job category and career stage

def calculate_lifetime_earnings_loss(annual_gap, years_remaining=30):
    total_loss = 0.0
    for year in range(years_remaining):
        total_loss += annual_gap * ((1 + 0.03) ** year)  # Assuming a 3% annual increase
    return round(total_loss, 2)