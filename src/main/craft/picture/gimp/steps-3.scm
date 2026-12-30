; What only GIMP 3 can read: procedures whose values have names. Loaded by ./steps.scm's job when it runs in GIMP 3.
(define (jpeg-3 i file quality)
  (file-jpeg-export #:run-mode RUN-NONINTERACTIVE #:image i #:file file #:quality (/ quality 100) #:sub-sampling (if (> quality 84) "sub-sampling-1x1" "sub-sampling-2x2")))
(define (webp-3 i file quality)
  (file-webp-export #:run-mode RUN-NONINTERACTIVE #:image i #:file file #:quality quality #:alpha-quality 100))
(define (png-3 i file compression)
  (file-png-export #:run-mode RUN-NONINTERACTIVE #:image i #:file file #:compression compression #:time FALSE))
