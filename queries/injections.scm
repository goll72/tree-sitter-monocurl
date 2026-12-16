(call
  function: (identifier) @_typst_constructor
  arguments: (argument_list
    (argument
      value: (expression
        (multiline_string_literal
          content: (string_content) @injection.content))))
  (#eq? @_typst_constructor "Typst")
  (#set! injection.language "typst"))

(call
  function: (identifier) @_tex_constructor
  arguments: (argument_list
    (argument
      value: (expression
        (multiline_string_literal
          content: (string_content) @injection.content))))
  (#eq? @_tex_constructor "Tex")
  (#set! injection.language "latex"))
