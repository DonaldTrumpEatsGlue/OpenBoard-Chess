local Players = game:GetService("Players")

local handledPrompts = {}

local function getSpotSeat(prompt)
	local spot = prompt.Parent and prompt.Parent.Parent
	if not spot then
		return nil
	end

	local chair = spot:FindFirstChild("Chair")
	return chair and chair:FindFirstChild("Seat")
end

local function hardLockSeat(seat)
	if seat then
		seat.Disabled = true
		seat.CanCollide = false
	end
end

local function handlePrompt(prompt)
	if handledPrompts[prompt] then
		return
	end

	handledPrompts[prompt] = true

	prompt.Enabled = true
	prompt.RequiresLineOfSight = false
	prompt.MaxActivationDistance = 8
	prompt.HoldDuration = 0

	local seat = getSpotSeat(prompt)
	hardLockSeat(seat)

	prompt.Triggered:Connect(function(player)
		local character = player.Character
		local humanoid = character and character:FindFirstChildOfClass("Humanoid")

		if not humanoid or humanoid.Health <= 0 or not seat or seat.Occupant then
			return
		end

		seat.Disabled = false
		seat.CanCollide = true
		prompt.Enabled = false
		seat:Sit(humanoid)

		task.delay(0.1, function()
			hardLockSeat(seat)
		end)
	end)

	if seat then
		seat:GetPropertyChangedSignal("Occupant"):Connect(function()
			if seat.Occupant then
				prompt.Enabled = false
				hardLockSeat(seat)
			else
				prompt.Enabled = true
				hardLockSeat(seat)
			end
		end)
	end
end

local function scan(container)
	for _, descendant in container:GetDescendants() do
		if descendant:IsA("ProximityPrompt") and descendant.ActionText == "Join UNO" then
			handlePrompt(descendant)
		end
	end
end

scan(workspace)
workspace.DescendantAdded:Connect(function(descendant)
	if descendant:IsA("ProximityPrompt") and descendant.ActionText == "Join UNO" then
		handlePrompt(descendant)
	end
end)

Players.PlayerAdded:Connect(function(player)
	player.CharacterAdded:Connect(function(character)
		task.defer(function()
			scan(workspace)
		end)
	end)
end)

