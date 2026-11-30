def safe_div(a, b):
    try:
        q = a / b
    except ZeroDivisionError:
        q = 0
    return q
