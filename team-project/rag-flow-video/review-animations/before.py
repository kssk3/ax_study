pending = [None]

def tracer(frame, event, arg):
    if pending[0] is not None:
        steps.append(pending[0])
    if event == "line":
        pending[0] = frame.f_lineno
