package main

import (
	"context"
	"strings"
	"testing"
	"time"
)

var size = Size{Width: 160, Height: 56}

// lay lays a graph out, and fails the test when it can't be.
func lay(t *testing.T, request Request) *Response {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	response, err := layOut(ctx, request)
	if err != nil {
		t.Fatal(err)
	}
	return response
}

func holds(outer, inner Box) bool {
	return outer.X <= inner.X && outer.Y <= inner.Y &&
		outer.X+outer.Width >= inner.X+inner.Width &&
		outer.Y+outer.Height >= inner.Y+inner.Height
}

func TestKeepsSizesAndFlowsInTheDirection(t *testing.T) {
	for direction, flows := range map[string]func(a, b Box) bool{
		"down":  func(a, b Box) bool { return a.Y+a.Height < b.Y },
		"up":    func(a, b Box) bool { return a.Y > b.Y+b.Height },
		"right": func(a, b Box) bool { return a.X+a.Width < b.X },
		"left":  func(a, b Box) bool { return a.X > b.X+b.Width },
	} {
		laid := lay(t, Request{
			Direction: direction,
			Nodes: []Node{
				{ID: "a", Size: size},
				{ID: "b", Shape: "diamond", Size: Size{Width: 256, Height: 142}},
			},
			Edges: []Edge{{ID: "e", Source: "a", Target: "b"}},
		})
		if laid.Nodes[0].Size != size || laid.Nodes[1].Width != 256 || laid.Nodes[1].Height != 142 {
			t.Errorf("%s changed the sizes: %+v", direction, laid.Nodes)
		}
		if !flows(laid.Nodes[0], laid.Nodes[1]) {
			t.Errorf("%s doesn't flow that way: %+v", direction, laid.Nodes)
		}
	}
}

func TestPutsNodesInTheirGroups(t *testing.T) {
	// The inner group is listed before the group around it.
	laid := lay(t, Request{
		Direction: "down",
		Nodes: []Node{
			{ID: "a", Size: size},
			{ID: "b", Parent: "inner", Size: size},
		},
		Groups: []Group{
			{ID: "inner", Parent: "outer", Size: size},
			{ID: "outer", Size: size},
			{ID: "empty", Size: size},
		},
		Edges: []Edge{
			{ID: "into", Source: "a", Target: "b"},
			{ID: "whole", Source: "a", Target: "empty"},
		},
	})
	inner, outer := laid.Groups[0], laid.Groups[1]
	if !holds(inner, laid.Nodes[1]) || !holds(outer, inner) || holds(outer, laid.Nodes[0]) {
		t.Errorf("the groups don't hold their content: %+v", laid)
	}
}

func TestKeepsTitlesOfGroupsClear(t *testing.T) {
	title := Size{Width: 220, Height: 92}
	laid := lay(t, Request{
		Direction: "down",
		Nodes: []Node{
			{ID: "a", Size: size},
			{ID: "b", Parent: "inner", Size: size},
		},
		Groups: []Group{
			{ID: "outer", Title: title, Size: size},
			{ID: "inner", Parent: "outer", Title: title, Size: size},
		},
		Edges: []Edge{{ID: "into", Source: "a", Target: "b"}},
	})
	outer, inner := laid.Groups[0], laid.Groups[1]
	if inner.Y-outer.Y < title.Height || laid.Nodes[1].Y-inner.Y < title.Height {
		t.Errorf("there is no room for the titles: %+v", laid)
	}
	if inner.Width < title.Width {
		t.Errorf("the group is narrower than its title: %+v", inner)
	}
	for _, group := range laid.Groups {
		for i, to := range laid.Edges[0].Points[1:] {
			from := laid.Edges[0].Points[i]
			if min(from.X, to.X) < group.X+title.Width && max(from.X, to.X) > group.X &&
				min(from.Y, to.Y) < group.Y+title.Height && max(from.Y, to.Y) > group.Y {
				t.Errorf("the line runs through the title of %s: %+v", group.ID, laid)
			}
		}
	}
}

func TestTellsIdsApartAndPlacesLabels(t *testing.T) {
	laid := lay(t, Request{
		Direction: "down",
		Nodes: []Node{
			{ID: "A.b", Size: size},
			{ID: "a.B", Size: size},
			{ID: "label", Size: size},
		},
		Edges: []Edge{
			{ID: "one", Source: "A.b", Target: "a.B", Label: &Size{Width: 60, Height: 18}},
			{ID: "two", Source: "A.b", Target: "a.B"},
			{ID: "self", Source: "label", Target: "label", Label: &Size{Width: 60, Height: 18}},
		},
	})
	if laid.Nodes[0].ID != "A.b" || laid.Nodes[1].ID != "a.B" || laid.Nodes[0].Point == laid.Nodes[1].Point {
		t.Errorf("the nodes are mixed up: %+v", laid.Nodes)
	}
	if laid.Edges[0].LabelPos == nil || laid.Edges[1].LabelPos != nil || laid.Edges[2].LabelPos == nil {
		t.Errorf("the labels are mixed up: %+v", laid.Edges)
	}
}

func TestGivesTheSameLayoutAgain(t *testing.T) {
	request := Request{
		Direction: "down",
		Nodes:     []Node{{ID: "a", Size: size}, {ID: "b", Size: size}, {ID: "c", Size: size}, {ID: "d", Size: size}},
		Edges: []Edge{
			{ID: "1", Source: "a", Target: "b"},
			{ID: "2", Source: "a", Target: "c"},
			{ID: "3", Source: "b", Target: "d"},
			{ID: "4", Source: "c", Target: "d"},
			{ID: "5", Source: "d", Target: "a"},
		},
	}
	first, second := lay(t, request), lay(t, request)
	for i := range first.Nodes {
		if first.Nodes[i] != second.Nodes[i] {
			t.Errorf("%+v moved to %+v", first.Nodes[i], second.Nodes[i])
		}
	}
}

func TestLaysOutNothing(t *testing.T) {
	laid := lay(t, Request{Direction: "down"})
	if laid.Nodes == nil || laid.Groups == nil || laid.Edges == nil {
		t.Errorf("an empty graph isn't empty lists: %+v", laid)
	}
}

func TestSaysWhatIsWrongWithAGraph(t *testing.T) {
	for reason, request := range map[string]Request{
		"inside itself": {Groups: []Group{{ID: "a", Parent: "b", Size: size}, {ID: "b", Parent: "a", Size: size}}},
		"no group":      {Nodes: []Node{{ID: "a", Parent: "gone", Size: size}}},
		"no source":     {Nodes: []Node{{ID: "a", Size: size}}, Edges: []Edge{{ID: "e", Source: "gone", Target: "a"}}},
		"have the id":   {Nodes: []Node{{ID: "a", Size: size}, {ID: "a", Size: size}}},
	} {
		if _, err := layOut(context.Background(), request); err == nil || !strings.Contains(err.Error(), reason) {
			t.Errorf("expected %q, got %v", reason, err)
		}
	}
}
